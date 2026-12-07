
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

    blockReason: {
      type: String,
      default: '',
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
  const number =
    value == null || String(value).trim() === ''
      ? fallback
      : Number(value)

  return Math.max(
    min,
    Math.min(
      max,
      Number.isFinite(number)
        ? Math.floor(number)
        : fallback
    )
  )
}

// ==========================================
// GLOBAL DAILY LIMIT
// ==========================================

function getDailyLimit() {
  return getNumber(
    process.env.GEMINI_DAILY_REQUEST_LIMIT,
    40,
    1,
    10000
  )
}

// ==========================================
// SERVICE DAILY LIMIT
// ==========================================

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

// ==========================================
// MINIMUM REQUEST INTERVAL
// ==========================================

function getMinInterval() {
  return getNumber(
    process.env.GEMINI_MIN_REQUEST_INTERVAL_SECONDS,
    10,
    1,
    300
  ) * 1000
}

// ==========================================
// HTTP 429 COOLDOWN
// ==========================================

function getCooldown() {
  return getNumber(
    process.env.GEMINI_QUOTA_COOLDOWN_MINUTES,
    60,
    1,
    1440
  ) * 60000
}

// ==========================================
// HTTP 503 RETRY CONFIGURATION
// ==========================================

function getMaxRetries() {
  return getNumber(
    process.env.GEMINI_MAX_RETRIES,
    3,
    0,
    5
  )
}

function getRetryDelay() {
  return getNumber(
    process.env.GEMINI_RETRY_DELAY_SECONDS,
    5,
    1,
    60
  ) * 1000
}

function getUnavailableCooldown() {
  return getNumber(
    process.env.GEMINI_UNAVAILABLE_COOLDOWN_MINUTES,
    5,
    1,
    60
  ) * 60000
}

// ==========================================
// GOOGLE DAILY QUOTA DATE
// ==========================================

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

// ==========================================
// SLEEP HELPER
// ==========================================

function sleep(ms) {
  return new Promise(resolve =>
    setTimeout(resolve, ms)
  )
}

// ==========================================
// ERROR HELPERS
// ==========================================

function quotaError(message) {
  const error = new Error(message)

  error.status = 429

  return error
}

function unavailableError(message) {
  const error = new Error(message)

  error.status = 503

  return error
}

// ==========================================
// DETECT PROVIDER ERROR STATUS
// ==========================================

function getErrorStatus(error) {
  const candidates = [
    error?.status,
    error?.statusCode,
    error?.code,
    error?.response?.status,
    error?.error?.code,
    error?.cause?.status,
  ]

  for (const value of candidates) {
    const status = Number(value)

    if (
      Number.isInteger(status) &&
      status >= 400 &&
      status <= 599
    ) {
      return status
    }
  }

  const message = String(
    error?.message || ''
  )

  // Google API errors may contain JSON.

  try {
    const parsed = JSON.parse(message)

    const status = Number(
      parsed?.error?.code ??
      parsed?.code
    )

    if (
      Number.isInteger(status) &&
      status >= 400 &&
      status <= 599
    ) {
      return status
    }
  } catch {
    // Not a JSON-formatted error.
  }

  const match = message.match(
    /\b(429|500|502|503|504)\b/
  )

  if (match) {
    return Number(match[1])
  }

  if (
    /RESOURCE_EXHAUSTED/i.test(message)
  ) {
    return 429
  }

  if (
    /\bUNAVAILABLE\b/i.test(message)
  ) {
    return 503
  }

  return null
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
    throw new Error(
      'GEMINI_API_KEY is missing'
    )
  }

  if (!client) {
    client = new GoogleGenAI({
      apiKey,
    })
  }

  return client
}

// ==========================================
// GLOBAL COOLDOWN CHECK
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
    const blockedUntil =
      new Date(state.blockedUntil).toISOString()

    if (
      state.blockReason === 'provider-unavailable'
    ) {
      throw unavailableError(
        `Gemini is temporarily unavailable until ${blockedUntil}`
      )
    }

    throw quotaError(
      `Gemini quota cooldown is active until ${blockedUntil}`
    )
  }

  return state
}

// ==========================================
// ACTIVATE PERSISTENT COOLDOWN
// ==========================================

async function blockGemini(
  duration,
  reason,
  description
) {
  const blockedUntil = new Date(
    Date.now() + duration
  )

  // Update the reason and expiry together,
  // only when extending the existing cooldown.

  try {
    await GeminiQuota.updateOne(
      {
        _id: 'gemini-global',

        $or: [
          {
            blockedUntil: {
              $lt: blockedUntil,
            },
          },
          {
            blockedUntil: null,
          },
        ],
      },
      {
        $set: {
          blockedUntil,
          blockReason: reason,
        },
      },
      {
        upsert: true,
      }
    )
  } catch (error) {
    // Another process may already have created
    // a longer cooldown for this same record.

    if (error.code !== 11000) {
      throw error
    }
  }

  const state = await GeminiQuota
    .findById('gemini-global')
    .lean()

  const actualBlockedUntil =
    state?.blockedUntil
      ? new Date(state.blockedUntil).toISOString()
      : blockedUntil.toISOString()

  console.warn(
    `[Gemini] ${description}. Cooldown until:`,
    actualBlockedUntil
  )
}

// ==========================================
// ATOMIC QUOTA RESERVATION
// ==========================================

async function reserveRequest(service) {
  validateService(service)

  const field = SERVICE_CONFIG[service].field

  const serviceLimit =
    getServiceLimit(service)

  const dailyLimit =
    getDailyLimit()

  if (serviceLimit <= 0) {
    throw quotaError(
      `Gemini budget disabled for ${service}`
    )
  }

  // Check persistent provider cooldown.

  const globalState =
    await checkCooldown()

  const lastRequestAt =
    globalState?.lastRequestAt
      ? new Date(
          globalState.lastRequestAt
        ).getTime()
      : 0

  // Respect configured request interval.

  const remainingWait =
    getMinInterval() -
    (Date.now() - lastRequestAt)

  if (remainingWait > 0) {
    await sleep(remainingWait)
  }

  // Check again after waiting.

  await checkCooldown()

  // Calculate the quota date after waiting.

  const dailyId =
    `gemini-${getToday()}`

  // Preserve existing MongoDB quota records.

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

  // Record the latest request time.

  await GeminiQuota.updateOne(
    {
      _id: 'gemini-global',
    },

    {
      $max: {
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
// CALCULATE EXPONENTIAL BACKOFF
// ==========================================

function getBackoffDelay(attempt) {
  const baseDelay = Math.min(
    60000,
    getRetryDelay() *
      Math.pow(2, attempt)
  )

  const jitter =
    Math.floor(Math.random() * 1000)

  return baseDelay + jitter
}

// ==========================================
// EXECUTE GEMINI REQUEST
// AUTOMATIC HTTP 503 RECOVERY
// ==========================================

async function executeRequest(
  prompt,
  service
) {
  if (
    typeof prompt !== 'string' ||
    !prompt.trim()
  ) {
    throw new Error(
      'Gemini prompt is empty'
    )
  }

  validateService(service)

  const ai = getGeminiClient()

  const model =
    process.env.GEMINI_MODEL ||
    'gemini-3.1-flash-lite'

  const maxRetries =
    getMaxRetries()

  let lastError = null

  for (
    let attempt = 0;
    attempt <= maxRetries;
    attempt++
  ) {

    // ======================================
    // RESERVE QUOTA FOR EVERY ATTEMPT
    // ======================================

    // Keep reservation outside the provider
    // catch block so local quota exhaustion
    // is not mistaken for a provider error.

    await reserveRequest(service)

    try {
      console.log(
        `[Gemini] ${service} | Model: ${model} | Attempt: ${attempt + 1}/${maxRetries + 1}`
      )

      // ====================================
      // GENERATE AI RESPONSE
      // ====================================

      const response =
        await ai.models.generateContent({
          model,

          contents: prompt,

          config: {
            temperature: 0.2,
            maxOutputTokens: 4096,
          },
        })

      const text =
        response.text || ''

      if (!text.trim()) {
        throw new Error(
          'Gemini returned empty content'
        )
      }

      // ====================================
      // SUCCESSFUL RECOVERY
      // ====================================

      if (attempt > 0) {
        console.log(
          `[Gemini] ${service} recovered successfully after ${attempt} retry attempt(s)`
        )
      }

      return {
        text,
      }

    } catch (error) {
      lastError = error

      const status =
        getErrorStatus(error)

      // ====================================
      // HTTP 429: PROVIDER QUOTA EXCEEDED
      // ====================================

      if (status === 429) {
        try {
          await blockGemini(
            getCooldown(),
            'provider-quota',
            'Provider quota exceeded'
          )
        } catch (storageError) {
          console.error(
            '[Gemini] Failed to save quota cooldown:',
            storageError?.message
          )
        }

        throw error
      }

      // ====================================
      // TEMPORARY PROVIDER ERRORS
      // ====================================

      const isRetryable = [
        500,
        502,
        503,
        504,
      ].includes(status)

      // Do not retry permanent errors.

      if (!isRetryable) {
        console.error(
          `[Gemini] ${service} non-retryable error:`,
          error?.message || 'Unknown error'
        )

        throw error
      }

      // ====================================
      // ALL RETRIES EXHAUSTED
      // ====================================

      if (attempt >= maxRetries) {
        try {
          await blockGemini(
            getUnavailableCooldown(),
            'provider-unavailable',
            `Provider unavailable after ${attempt + 1} attempts`
          )
        } catch (storageError) {
          console.error(
            '[Gemini] Failed to save unavailable cooldown:',
            storageError?.message
          )
        }

        console.error(
          `[Gemini] ${service} failed after all retry attempts`
        )

        throw error
      }

      // ====================================
      // EXPONENTIAL BACKOFF + JITTER
      // ====================================

      const delay =
        getBackoffDelay(attempt)

      console.warn(
        `[Gemini] ${service} temporary HTTP ${status}. ` +
        `Retry ${attempt + 1}/${maxRetries} ` +
        `in ${(delay / 1000).toFixed(1)} seconds`
      )

      await sleep(delay)
    }
  }

  throw lastError ||
    new Error('Gemini request failed')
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

  // Process Gemini requests sequentially
  // within this backend process.

  const request = requestQueue.then(
    () => executeRequest(
      prompt,
      service
    )
  )

  // Keep the queue working even if an
  // individual request fails.

  requestQueue =
    request.catch(() => {})

  return request
}

// ==========================================
// GET CURRENT GEMINI USAGE
// ==========================================

export async function getGeminiUsage(
  service
) {
  const date = getToday()

  const quota = await GeminiQuota
    .findById(`gemini-${date}`)
    .lean()

  const globalState = await GeminiQuota
    .findById('gemini-global')
    .lean()

  const used =
    quota?.requestCount || 0

  const limit =
    getDailyLimit()

  const globalRemaining =
    Math.max(0, limit - used)

  const services = {}

  // ========================================
  // INDIVIDUAL SERVICE USAGE
  // ========================================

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

  // ========================================
  // GLOBAL COOLDOWN STATUS
  // ========================================

  const blockedUntil =
    globalState?.blockedUntil || null

  const isBlocked =
    Boolean(
      blockedUntil &&
      new Date(blockedUntil).getTime() >
        Date.now()
    )

  const blockReason =
    isBlocked
      ? globalState?.blockReason || 'provider-quota'
      : null

  // ========================================
  // USAGE RESPONSE
  // ========================================

  const result = {
    date,
    used,
    limit,

    remaining: globalRemaining,

    blockedUntil,

    isBlocked,

    blockReason,

    services,
  }

  // ========================================
  // RETURN SPECIFIC SERVICE USAGE
  // ========================================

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
