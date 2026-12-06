
import 'dotenv/config'

import mongoose from 'mongoose'

import User from './src/models/user.model.js'
import Payment from './src/models/payment.model.js'
import PushSubscription from './src/models/pushSubscription.model.js'
import NewsArticle from './src/models/newsArticle.model.js'

// Signal Expiry Email Service

import {
  startSignalExpiryEmails,
} from './src/services/signalExpiryEmails.service.js'

// AI News Scheduler

import {
  startNewsScheduler,
} from './src/jobs/newsScheduler.js'

// Automatic News Image Recovery

import {
  startNewsImageRecovery,
} from './src/services/newsImageRecovery.service.js'

// ==========================================
// START BACKEND SERVER
// ==========================================

async function startServer() {
  try {

    // Validate environment variables

    for (const name of [
      'MONGODB_URI',
      'ADMIN_API_KEY',
      'FRONTEND_URL',
      'SESSION_SECRET',
      'OTP_SECRET',
      'GOOGLE_CLIENT_ID',
    ]) {
      if (!process.env[name]?.trim()) {
        throw new Error(
          `Missing environment variable: ${name}`
        )
      }
    }

    // Validate server port

    const port = Number(
      process.env.PORT || 5000
    )

    if (
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      throw new Error(
        'PORT must be between 1 and 65535'
      )
    }

    // Connect MongoDB

    await mongoose.connect(
      process.env.MONGODB_URI,
      {
        serverSelectionTimeoutMS: 15000,
      }
    )

    // Initialize database indexes

    await User.init()
    await Payment.init()
    await PushSubscription.init()
    await NewsArticle.init()

    console.log('MongoDB connected')

    // Initialize Express and Redis

    const { default: app } =
      await import('./src/app.js')

    console.log(
      'Node.js version:',
      process.version
    )

    // Start HTTP server

    const server = app.listen(
      port,
      '0.0.0.0',
      () => {
        console.log(
          `API listening on port ${port}`
        )

        // Signal Expiry Email Service

        startSignalExpiryEmails()

        // Breaking News and Latest Articles

        startNewsScheduler()

        // Automatic News Image Recovery

        startNewsImageRecovery()
      }
    )

    // Server error handling

    server.on('error', error => {
      console.error(
        'Server error:',
        error.message
      )

      process.exit(1)
    })

  } catch (error) {
    console.error(
      'Startup failed:',
      error.message
    )

    process.exit(1)
  }
}

startServer()
