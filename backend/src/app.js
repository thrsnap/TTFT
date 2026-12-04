
import 'dotenv/config'

import { createHash, timingSafeEqual } from 'node:crypto'
import express from 'express'
import cors from 'cors'
import session from 'express-session'
import MongoStore from 'connect-mongo'

import signalRoutes from './routes/signal.routes.js'
import signalHistoryRoutes from './routes/signalHistory.routes.js'
import economicEventRoutes from './routes/calendar.route.js'
import authRoutes from './routes/auth.routes.js'
import adminRouter from './routes/admin.routes.js'
import analysisRoutes from './routes/analysis.routes.js'
import courseRoutes from './routes/course.routes.js'
import paymentRoutes from './routes/payment.route.js'

// AI Breaking News and Latest Articles.
import aiNewsRouter from './routes/aiNews.routes.js'
import adminNewsRouter from './routes/adminNews.routes.js'

import mediaRoutes from './routes/media.routes.js'
import dailySignalRoutes from './routes/dailySignal.routes.js'

import {
  publicSupportRouter,
  adminSupportRouter,
} from './routes/support.routes.js'

import { requireUser } from './controllers/auth.controller.js'
import requireAdmin from './middleware/requireAdmin.js'
import { connectRedis } from './config/redis.js'

import {
  createApiLimiter,
  createLoginLimiter,
} from './middleware/rateLimiter.js'

import journalRoutes from './routes/journal.routes.js'
import adminJournalRoutes from './routes/adminJournal.routes.js'
import Journal from './models/journal.model.js'

import {
  createJournalReactionRouter,
} from './routes/journalReaction.routes.js'

import tradeJournalRoutes from './routes/tradeJournal.routes.js'
import profilePhotoRoutes from './routes/profilePhoto.routes.js'
import pushRoutes from './routes/push.routes.js'
import youtubeRoutes from './routes/youtube.routes.js'

const app = express()

app.set('trust proxy', 1)
app.disable('x-powered-by')

const production = process.env.NODE_ENV === 'production'
const sameSite = (process.env.COOKIE_SAME_SITE || 'lax').trim()

// ==========================================
// ENVIRONMENT VALIDATION
// ==========================================

for (const name of [
  'MONGODB_URI',
  'FRONTEND_URL',
  'SESSION_SECRET',
  'OTP_SECRET',
]) {
  if (!process.env[name]?.trim()) {
    throw new Error(
      `${name} is missing from your backend .env`
    )
  }
}

for (const name of [
  'SESSION_SECRET',
  'OTP_SECRET',
]) {
  if (process.env[name].length < 32) {
    throw new Error(
      `${name} must contain at least 32 characters`
    )
  }
}

// Optional Economic Calendar API key.
const calendarApiKey =
  process.env.CALENDAR_API_KEY?.trim()

if (
  calendarApiKey &&
  calendarApiKey.length < 32
) {
  throw new Error(
    'CALENDAR_API_KEY must contain at least 32 characters'
  )
}

if (!['lax', 'strict', 'none'].includes(sameSite)) {
  throw new Error(
    'COOKIE_SAME_SITE must be lax, strict, or none'
  )
}

if (sameSite === 'none' && !production) {
  throw new Error(
    'Use COOKIE_SAME_SITE=lax for local HTTP development.'
  )
}

// ==========================================
// ALLOWED FRONTEND ORIGINS
// ==========================================

const frontendUrls = [
  process.env.FRONTEND_URL?.trim(),
  process.env.ADMIN_FRONTEND_URL?.trim(),
].filter(Boolean)

const allowedOrigins = [
  ...new Set(
    frontendUrls.map(value => {
      const url = new URL(value)

      if (
        !['http:', 'https:'].includes(url.protocol)
      ) {
        throw new Error(
          'Frontend URLs must use HTTP or HTTPS'
        )
      }

      return url.origin
    })
  ),
]

console.log('Auth configuration:', {
  nodeEnv: process.env.NODE_ENV,
  secureCookie: production,
  sameSite,
  allowedOrigins,
})

// ==========================================
// CORS
// ==========================================

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}))

app.use(
  express.json({
    limit: '20kb',
  })
)

// ==========================================
// MONGODB SESSION STORE
// ==========================================

const sessionStore = MongoStore.create({
  mongoUrl: process.env.MONGODB_URI,
  collectionName: 'sessions',
})

sessionStore.on('error', error => {
  console.error(
    'Session store error:',
    error.name
  )
})

// Session configuration.

app.use(session({
  name: 'cmm.sid',

  secret: process.env.SESSION_SECRET,

  resave: false,

  saveUninitialized: false,

  store: sessionStore,

  cookie: {
    httpOnly: true,

    secure: production,

    sameSite,

    maxAge: 7 * 24 * 60 * 60 * 1000,

    path: '/',
  },
}))

// Existing Daily Signal mount.

app.use(
  '/api/daily-signals',
  dailySignalRoutes
)

// ==========================================
// REDIS AND RATE LIMITING
// ==========================================

await connectRedis()

app.use('/api', createApiLimiter())

app.post(
  '/api/auth/login',
  createLoginLimiter()
)

// ==========================================
// REQUEST PROTECTION
// ==========================================

function trustedMutation(req) {
  const origin = req.get('Origin')

  return (
    req.get('X-CMM-Request') === '1' &&
    (
      !origin ||
      allowedOrigins.includes(origin)
    )
  )
}

function protectJsonMutations(req, res, next) {
  res.set('Cache-Control', 'no-store')

  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(
      req.method
    ) &&
    (
      !trustedMutation(req) ||
      !req.is('application/json')
    )
  ) {
    return res.status(403).json({
      message: 'Request not allowed.',
    })
  }

  return next()
}

function protectNewsMutations(req, res, next) {
  if (
    ['GET', 'HEAD', 'OPTIONS'].includes(
      req.method
    )
  ) {
    return next()
  }

  if (!trustedMutation(req)) {
    return res.status(403).json({
      message: 'Request not allowed.',
    })
  }

  return requireUser(req, res, next)
}

// ==========================================
// ECONOMIC CALENDAR API PROTECTION
// ==========================================

function protectCalendarMutations(
  req,
  res,
  next
) {
  res.set('Cache-Control', 'no-store')

  req.calendarApiAuthenticated = false

  const path =
    req.path.replace(/\/+$/, '') || '/'

  const canCreateWithKey =
    req.method === 'POST' &&
    ['/', '/bulk'].includes(path)

  const providedKey = req.get('X-API-Key')

  if (
    canCreateWithKey &&
    providedKey !== undefined
  ) {
    if (!calendarApiKey) {
      return res.status(503).json({
        message:
          'Calendar API-key access is not configured.',
      })
    }

    const hash = value =>
      createHash('sha256')
        .update(value)
        .digest()

    const valid = timingSafeEqual(
      hash(providedKey),
      hash(calendarApiKey)
    )

    if (!valid) {
      return res.status(401).json({
        message: 'Invalid calendar API key.',
      })
    }

    if (!req.is('application/json')) {
      return res.status(415).json({
        message:
          'Use Content-Type: application/json.',
      })
    }

    req.calendarApiAuthenticated = true

    return next()
  }

  return protectNewsMutations(
    req,
    res,
    next
  )
}

// ==========================================
// PUBLIC AI NEWS
// ==========================================

// Automatic Breaking News and Latest Articles.
// Google News RSS + Gemini AI.

app.use(
  '/api/ai-news',
  aiNewsRouter
)

// ==========================================
// AUTHENTICATION
// ==========================================

app.use(
  '/api/auth',
  protectJsonMutations,
  authRoutes
)

// Account-scoped Web Push subscriptions.

app.use(
  '/api/push',
  protectJsonMutations,
  requireUser,
  pushRoutes,
)

// YouTube live status.

app.use(
  '/api/youtube',
  youtubeRoutes
)

// ==========================================
// PROFILE AND COMMUNITY
// ==========================================

app.use(
  '/api/profile',
  profilePhotoRoutes
)

app.use(
  '/api/journals',
  journalRoutes
)

app.use(
  '/api/admin/journals',
  adminJournalRoutes
)

app.use(
  '/api/journal-reactions',

  protectJsonMutations,

  createJournalReactionRouter({
    Journal,
    requireUser,
  }),
)

app.use(
  '/api/trade-journal',
  tradeJournalRoutes
)

// ==========================================
// ADMIN PROTECTION
// ==========================================

app.use('/api/admin', (req, res, next) => {
  res.set('Cache-Control', 'no-store')

  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(
      req.method
    ) &&
    !trustedMutation(req)
  ) {
    return res.status(403).json({
      message: 'Request not allowed.',
    })
  }

  return next()
})

// ==========================================
// PAYMENTS
// ==========================================

app.use(
  '/api/payments',
  protectJsonMutations,
  requireUser,
  paymentRoutes,
)

// ==========================================
// SUPPORT
// ==========================================

app.use(
  '/api/support',
  publicSupportRouter
)

app.use(
  '/api/admin/support',
  requireUser,
  requireAdmin,
  adminSupportRouter,
)

// ==========================================
// ANALYSIS AND COURSES
// ==========================================

app.use(
  '/api/analysis',
  analysisRoutes
)

app.use(
  '/api/courses',
  courseRoutes
)

// ==========================================
// ADMIN ROUTES
// ==========================================

// Generic uploads before admin JSON router.

app.use(
  '/api/admin/upload',
  requireUser,
  requireAdmin,
)

// Admin AI News API.

app.use(
  '/api/admin/news',
  adminNewsRouter
)

// Existing admin routes.

app.use(
  '/api/admin',
  mediaRoutes
)

app.use(
  '/api/admin',
  adminRouter
)

// ==========================================
// SIGNALS AND HISTORY
// ==========================================

app.use(
  '/api/signals',
  protectNewsMutations,
  signalRoutes,
)

app.use(
  '/api/signal-history',
  protectJsonMutations,
  signalHistoryRoutes,
)

// ==========================================
// ECONOMIC CALENDAR
// ==========================================

app.use(
  '/api/calendar',
  protectCalendarMutations,
  economicEventRoutes,
)

// ==========================================
// USER DASHBOARD
// ==========================================

app.get(
  '/api/dashboard',
  requireUser,
  (req, res) => {
    res.set(
      'Cache-Control',
      'no-store'
    )

    return res.json({
      message:
        `Welcome, ${req.user.username}!`,
    })
  }
)

// ==========================================
// 404 HANDLER
// ==========================================

app.use((req, res) => {
  return res.status(404).json({
    message: 'Route not found',
  })
})

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error)
  }

  if (error.code === 11000) {
    return res.status(409).json({
      message:
        'A record with these unique details already exists.',
    })
  }

  if (
    error.name === 'ValidationError' ||
    error.name === 'CastError'
  ) {
    return res.status(400).json({
      message: error.message,
    })
  }

  if (error.name === 'VersionError') {
    return res.status(409).json({
      message:
        'The record changed. Refresh and try again.',
    })
  }

  if (
    error.status >= 400 &&
    error.status < 500
  ) {
    return res.status(error.status).json({
      message:
        error.type === 'entity.parse.failed'
          ? 'Invalid JSON body'
          : error.message,
    })
  }

  // Push configuration and provider failures.

  if (
    [502, 503].includes(error.status) &&
    typeof error.code === 'string' &&
    error.code.startsWith('PUSH_')
  ) {
    return res.status(error.status).json({
      message: error.message,
    })
  }

  console.error(
    'Server error:',
    error.stack || error
  )

  return res.status(500).json({
    message: 'Internal server error',
  })
})

export default app
