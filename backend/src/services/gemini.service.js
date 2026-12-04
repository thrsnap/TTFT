
import { GoogleGenAI } from '@google/genai'
import mongoose from 'mongoose'

let client = null
let requestQueue = Promise.resolve()

// ==========================================
// PERSISTENT API QUOTA STORAGE
// ==========================================

const geminiQuotaSchema = new mongoose.Schema(
  {
    _id: String,

    requestCount: {
      type: Number,
      default: 0,
    },

    lastRequestAt: {
      type: Date,
      default: null,
    },

    blockedUntil: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

const GeminiQuota =
  mongoose.models.GeminiQuota ||
  mongoose.model('GeminiQuota', geminiQuotaSchema)

// ==========================================
// CONFIGURATION
// ==========================================

function getNumber(value, fallback, min, max) {
  const number = Number(value)

  return Number.isFinite(number)
    ? Math.max(min, Math.min(max, Math.floor(number)))
    : fallback
}

function getDailyLimit() {
  return getNumber(
    process.env.GEMINI_DAILY_REQUEST_LIMIT || 40,
    40,
    1,
    10000
  )
}

function getMinInterval() {
  return getNumber(
    process.env.GEMINI_MIN_REQUEST_INTERVAL_SECONDS || 10,
    10,
    1,
    300
  ) * 1000
}

function getCooldown() {
  return getNumber(
    process.env.GEMINI_QUOTA_COOLDOWN_MINUTES || 60,
    60,
    1,
    1440
  ) * 60 * 1000
}

function getToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())

  const get = type =>
    parts.find(part => part.type === type)?.value

  return `${get('year')}-${get('month')}-${get('day')}`
}

function sleep(ms) {
  return new Promise(resolve =>
    setTimeout(resolve, ms)
  )
}

function quotaError(message) {
  const error = new Error(message)
  error.status = 429

  return error
}

// ==========================================
// GEMINI CLIENT
// ==========================================

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing')
  }

  if (!client) {
    client = new GoogleGenAI({ apiKey })
  }

  return client
}

// ==========================================
// REQUEST PROTECTION
// ==========================================

async function reserveRequest() {
  const dailyId = `gemini-${getToday()}`
  const dailyLimit = getDailyLimit()

  const globalState = await GeminiQuota
    .findById('gemini-global')
    .lean()

  if (
    globalState?.blockedUntil &&
    new Date(globalState.blockedUntil).getTime() >
      Date.now()
  ) {
    throw quotaError(
      'Gemini quota cooldown is active'
    )
  }

  const lastRequestAt =
    globalState?.lastRequestAt
      ? new Date(globalState.lastRequestAt).getTime()
      : 0

  const remainingWait =
    getMinInterval() -
    (Date.now() - lastRequestAt)

  if (remainingWait > 0) {
    await sleep(remainingWait)
  }

  // Initialize today's quota document.
  await GeminiQuota.updateOne(
    { _id: dailyId },
    {
      $setOnInsert: {
        requestCount: 0,
      },
    },
    { upsert: true }
  )

  // Atomically reserve one request.
  const quota = await GeminiQuota.findOneAndUpdate(
    {
      _id: dailyId,
      requestCount: { $lt: dailyLimit },
    },
    {
      $inc: {
        requestCount: 1,
      },
    },
    {
      new: true,
    }
  )

  if (!quota) {
    console.warn(
      '[Gemini] Daily request limit reached'
    )

    throw quotaError(
      'Local Gemini daily request limit reached'
    )
  }

  await GeminiQuota.updateOne(
    { _id: 'gemini-global' },
    {
      $set: {
        lastRequestAt: new Date(),
      },
    },
    { upsert: true }
  )

  console.log(
    `[Gemini] Daily usage: ${quota.requestCount}/${dailyLimit}`
  )

  return quota
}

// ==========================================
// GENERATE CONTENT
// ==========================================

async function executeRequest(prompt) {
  if (
    typeof prompt !== 'string' ||
    !prompt.trim()
  ) {
    throw new Error('Gemini prompt is empty')
  }

  const ai = getGeminiClient()

  await reserveRequest()

  try {
    const response = await ai.models.generateContent({
      model:
        process.env.GEMINI_MODEL ||
        'gemini-3.1-flash-lite',

      contents: prompt,

      config: {
        temperature: 0.2,
        maxOutputTokens: 4096,
      },
    })

    const text = response.text || ''

    if (!text.trim()) {
      throw new Error('Gemini returned empty content')
    }

    return { text }

  } catch (error) {
    const isQuotaError =
      error.status === 429 ||
      error.code === 429 ||
      /429|RESOURCE_EXHAUSTED/i.test(
        String(error.message || '')
      )

    if (isQuotaError) {
      const blockedUntil = new Date(
        Date.now() + getCooldown()
      )

      await GeminiQuota.updateOne(
        { _id: 'gemini-global' },
        {
          $set: {
            blockedUntil,
          },
        },
        { upsert: true }
      )

      console.warn(
        '[Gemini] API quota exceeded. Blocked until:',
        blockedUntil.toISOString()
      )
    }

    throw error
  }
}

// ==========================================
// SHARED REQUEST QUEUE
// ==========================================

export function generateWithGemini(prompt) {
  const request = requestQueue.then(
    () => executeRequest(prompt)
  )

  // A failed request must not stop future requests.
  requestQueue = request.catch(() => {})

  return request
}

// ==========================================
// GET CURRENT USAGE
// ==========================================

export async function getGeminiUsage() {
  const quota = await GeminiQuota
    .findById(`gemini-${getToday()}`)
    .lean()

  const globalState = await GeminiQuota
    .findById('gemini-global')
    .lean()

  const used = quota?.requestCount || 0
  const limit = getDailyLimit()

  return {
    date: getToday(),
    used,
    limit,
    remaining: Math.max(0, limit - used),
    blockedUntil: globalState?.blockedUntil || null,
  }
}
