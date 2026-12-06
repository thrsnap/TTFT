import { GoogleGenAI } from '@google/genai'
import mongoose from 'mongoose'
import { AsyncLocalStorage } from 'node:async_hooks'

let client = null
let requestQueue = Promise.resolve()

const serviceContext = new AsyncLocalStorage()

// ==========================================
// SERVICE CONFIGURATION
// ==========================================

const SERVICE_CONFIG = {
  'breaking-news': {
    field: 'breakingNews',
    env: 'GEMINI_BREAKING_NEWS_DAILY_LIMIT',
    fallback: 15,
  },

  'latest-news': {
    field: 'latestNews',
    env: 'GEMINI_LATEST_NEWS_DAILY_LIMIT',
    fallback: 10,
  },

  'calendar-sync': {
    field: 'calendarSync',
    env: 'GEMINI_CALENDAR_SYNC_DAILY_LIMIT',
    fallback: 9,
  },

  'calendar-result': {
    field: 'calendarResult',
    env: 'GEMINI_CALENDAR_RESULT_DAILY_LIMIT',
    fallback: 6,
  },
}

// ==========================================
// PERSISTENT QUOTA STORAGE
// ==========================================

const geminiQuotaSchema = new mongoose.Schema(
  {
    _id: String,

    requestCount: {
      type: Number,
      default: 0,
    },

    serviceCounts: {
      breakingNews: {
        type: Number,
        default: 0,
      },

      latestNews: {
        type: Number,
        default: 0,
      },

      calendarSync: {
        type: Number,
        default: 0,
      },

      calendarResult: {
        type: Number,
        default: 0,
      },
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
  const number = Number(value ?? fallback)

  return Number.isFinite(number)
    ? Math.max(
        min,
        Math.min(max, Math.floor(number))
      )
    : fallback
}

function getDailyLimit() {
  return getNumber(
    process.env.GEMINI_DAILY_REQUEST_LIMIT,
    40,
    1,
    10000
  )
}

function getServiceLimit(service) {
  const config = SERVICE_CONFIG[service]

  if (!config) {
    throw new Error(
      `Unknown Gemini service: ${service}`
    )
  }

  return getNumber(
    process.env[config.env],
    config.fallback,
    0,
    getDailyLimit()
  )
}

function getMinInterval() {
  return getNumber(
    process.env.GEMINI_MIN_REQUEST_INTERVAL_SECONDS,
    10,
    1,
    300
  ) * 1000
}

function getCooldown() {
  return getNumber(
    process.env.GEMINI_QUOTA_COOLDOWN_MINUTES,
    60,
    1,
    1440
  ) * 60000
}

function getToday() {
  const parts = new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }
  ).formatToParts(new Date())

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
// SERVICE CONTEXT
// ==========================================

function validateService(service) {
  if (!Object.hasOwn(SERVICE_CONFIG, service)) {
    throw new Error(
      `Invalid Gemini service: ${service}`
    )
  }

  return service
}

export function runWithGeminiService(
  service,
  task
) {
  validateService(service)

  return serviceContext.run(
    service,
    task
  )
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
// GLOBAL COOLDOWN
// ==========================================

async function checkCooldown() {
  const state = await GeminiQuota
    .findById('gemini-global')
    .lean()

  if (
    state?.blockedUntil &&
    new Date(state.blockedUntil).getTime() >
      Date.now()
  ) {
    throw quotaError(
      'Gemini quota cooldown is active'
    )
  }

  return state
}

// ==========================================
// ATOMIC QUOTA RESERVATION
// ==========================================

async function reserveRequest(service) {
  validateService(service)

  const field = SERVICE_CONFIG[service].field
  const serviceLimit = getServiceLimit(service)
  const dailyLimit = getDailyLimit()

  if (serviceLimit <= 0) {
    throw quotaError(
      `Gemini budget disabled for ${service}`
    )
  }

  const globalState = await checkCooldown()

  const lastRequestAt =
    globalState?.lastRequestAt
      ? new Date(
          globalState.lastRequestAt
        ).getTime()
      : 0

  const remainingWait =
    getMinInterval() -
    (Date.now() - lastRequestAt)

  if (remainingWait > 0) {
    await sleep(remainingWait)
  }

  await checkCooldown()

  // Calculate the date after waiting.
  const dailyId = `gemini-${getToday()}`

  // Preserve existing usage records.
  try {
    await GeminiQuota.updateOne(
      {
        _id: dailyId,
      },
      {
        $setOnInsert: {
          requestCount: 0,
        },
      },
      {
        upsert: true,
      }
    )

  } catch (error) {
    if (error.code !== 11000) {
      throw error
    }
  }

  const servicePath =
    `serviceCounts.${field}`

  // Reserve total and service quota together.
  const quota = await GeminiQuota.findOneAndUpdate(
    {
      _id: dailyId,

      requestCount: {
        $lt: dailyLimit,
      },

      $or: [
        {
          [servicePath]: {
            $lt: serviceLimit,
          },
        },
        {
          [servicePath]: {
            $exists: false,
          },
        },
      ],
    },

    {
      $inc: {
        requestCount: 1,
        [servicePath]: 1,
      },
    },

    {
      returnDocument: 'after',
    }
  )

  if (!quota) {
    throw quotaError(
      `Gemini daily budget reached for ${service} or global limit reached`
    )
  }

  await GeminiQuota.updateOne(
    {
      _id: 'gemini-global',
    },

    {
      $set: {
        lastRequestAt: new Date(),
      },
    },

    {
      upsert: true,
    }
  )

  const serviceUsed =
    quota.serviceCounts?.[field] || 0

  console.log(
    `[Gemini] ${service}: ${serviceUsed}/${serviceLimit} | Total: ${quota.requestCount}/${dailyLimit}`
  )

  return quota
}

// ==========================================
// EXECUTE GEMINI REQUEST
// ==========================================

async function executeRequest(
  prompt,
  service
) {
  if (
    typeof prompt !== 'string' ||
    !prompt.trim()
  ) {
    throw new Error('Gemini prompt is empty')
  }

  validateService(service)

  const ai = getGeminiClient()

  await reserveRequest(service)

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
      throw new Error(
        'Gemini returned empty content'
      )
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
        {
          _id: 'gemini-global',
        },

        {
          $set: {
            blockedUntil,
          },
        },

        {
          upsert: true,
        }
      )

      console.warn(
        '[Gemini] Provider quota exceeded. Blocked until:',
        blockedUntil.toISOString()
      )
    }

    throw error
  }
}

// ==========================================
// SHARED REQUEST QUEUE
// ==========================================

export function generateWithGemini(
  prompt,
  options = {}
) {
  const service =
    options.service ||
    serviceContext.getStore()

  if (!service) {
    return Promise.reject(
      new Error(
        'Gemini service identifier is required'
      )
    )
  }

  const request = requestQueue.then(
    () => executeRequest(
      prompt,
      service
    )
  )

  requestQueue = request.catch(() => {})

  return request
}

// ==========================================
// GET CURRENT USAGE
// ==========================================

export async function getGeminiUsage(service) {
  const date = getToday()

  const quota = await GeminiQuota
    .findById(`gemini-${date}`)
    .lean()

  const globalState = await GeminiQuota
    .findById('gemini-global')
    .lean()

  const used = quota?.requestCount || 0
  const limit = getDailyLimit()

  const globalRemaining =
    Math.max(0, limit - used)

  const services = {}

  for (
    const [name, config]
    of Object.entries(SERVICE_CONFIG)
  ) {
    const serviceUsed =
      quota?.serviceCounts?.[config.field] || 0

    const serviceLimit =
      getServiceLimit(name)

    services[name] = {
      used: serviceUsed,

      limit: serviceLimit,

      remaining: Math.min(
        globalRemaining,
        Math.max(
          0,
          serviceLimit - serviceUsed
        )
      ),
    }
  }

  const result = {
    date,
    used,
    limit,
    remaining: globalRemaining,

    blockedUntil:
      globalState?.blockedUntil || null,

    services,
  }

  if (service !== undefined) {
    validateService(service)

    return {
      ...result,
      service,
      globalUsed: used,
      globalLimit: limit,
      globalRemaining,
      ...services[service],
    }
  }

  return result
}