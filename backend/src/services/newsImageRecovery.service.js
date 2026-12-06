
import mongoose from 'mongoose'

import NewsArticle from '../models/newsArticle.model.js'

import {
  enrichNewsImage,
} from './newsImage.service.js'

import {
  getApprovedPublisherUrls,
} from './newsVerification.service.js'

// ==========================================
// CONFIGURATION
// ==========================================

function readNumber(name, fallback, min, max) {
  const value = Number(
    process.env[name] || fallback
  )

  if (!Number.isFinite(value)) {
    return fallback
  }

  return Math.min(
    max,
    Math.max(min, Math.floor(value))
  )
}

const INTERVAL_MINUTES = readNumber(
  'NEWS_IMAGE_RECOVERY_INTERVAL_MINUTES',
  60,
  15,
  1440
)

const BATCH_SIZE = readNumber(
  'NEWS_IMAGE_RECOVERY_BATCH_SIZE',
  30,
  1,
  100
)

const MAX_ATTEMPTS = readNumber(
  'NEWS_IMAGE_RECOVERY_MAX_ATTEMPTS',
  3,
  1,
  10
)

const DELAY_MS = 3000

const HOUR_MS = 60 * 60 * 1000

let running = false

let scheduler = null

let startupTimer = null

const sleep = ms =>
  new Promise(resolve =>
    setTimeout(resolve, ms)
  )

// ==========================================
// CHECK CONFIGURATION
// ==========================================

function isEnabled() {
  return (
    process.env.NEWS_IMAGE_RECOVERY_ENABLED === 'true' &&
    process.env.NEWS_IMAGE_FETCH_ENABLED === 'true'
  )
}

// ==========================================
// MISSING IMAGE FILTER
// ==========================================

function missingImageFilter() {
  return {
    $or: [
      { image: '' },
      { image: null },
      { image: { $exists: false } },
      { image: /^\/images\/news\// },
    ],
  }
}

// ==========================================
// RETRY ELIGIBILITY
// ==========================================

function recoveryFilter(now) {
  return {
    $and: [
      {
        status: 'published',
      },

      missingImageFilter(),

      {
        $or: [
          {
            imageRecoveryAttempts: {
              $exists: false,
            },
          },

          {
            imageRecoveryAttempts: {
              $lt: MAX_ATTEMPTS,
            },
          },
        ],
      },

      {
        $or: [
          {
            imageRecoveryNextAt: null,
          },

          {
            imageRecoveryNextAt: {
              $lte: now,
            },
          },
        ],
      },
    ],
  }
}

// ==========================================
// RETRY DELAY
// ==========================================

function getNextRetry(attempts) {
  // Attempt 1: retry after 1 hour
  // Attempt 2: retry after 6 hours
  // Attempt 3+: retry after 24 hours,
  // unless maximum attempts is reached.

  const delayHours =
    attempts === 1
      ? 1
      : attempts === 2
        ? 6
        : 24

  return new Date(
    Date.now() + delayHours * HOUR_MS
  )
}

// ==========================================
// VALIDATE RECOVERED IMAGE
// ==========================================

function isPublisherImage(result) {
  if (!result) {
    return false
  }

  if (
    result.imageSource !== 'publisher' &&
    result.imageSource !== 'rss'
  ) {
    return false
  }

  try {
    const url = new URL(result.image)

    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password
    )

  } catch {
    return false
  }
}

// ==========================================
// RECOVER ONE ARTICLE
// ==========================================

async function recoverArticleImage(article) {
  const sourceUrls = [
    article.sourceUrl,

    ...getApprovedPublisherUrls(
      article.source
    ),
  ].filter(Boolean)

  const uniqueUrls = [
    ...new Set(sourceUrls),
  ]

  let recoveredOriginalUrl =
    article.originalUrl || ''

  if (!uniqueUrls.length) {
    return {
      success: false,

      originalUrl: recoveredOriginalUrl,

      reason: 'No approved publisher URL',
    }
  }

  for (const sourceUrl of uniqueUrls) {
    const result = await enrichNewsImage({
      ...article,

      sourceUrl,

      originalUrl: recoveredOriginalUrl,
    })

    if (result?.originalUrl) {
      recoveredOriginalUrl =
        result.originalUrl
    }

    if (isPublisherImage(result)) {
      return {
        success: true,

        image: result.image,

        imageSource: result.imageSource,

        originalUrl:
          recoveredOriginalUrl,

        sourceUrl,
      }
    }

    // Avoid repeatedly requesting a publisher
    // whose original article URL is known.

    if (recoveredOriginalUrl) {
      break
    }

    await sleep(DELAY_MS)
  }

  return {
    success: false,

    originalUrl: recoveredOriginalUrl,

    reason: 'Publisher image unavailable',
  }
}

// ==========================================
// CLAIM ARTICLE FOR RECOVERY
// ==========================================

async function claimArticle(articleId) {
  const now = new Date()

  return NewsArticle.findOneAndUpdate(
    {
      _id: articleId,

      ...recoveryFilter(now),
    },

    {
      $inc: {
        imageRecoveryAttempts: 1,
      },

      $set: {
        imageRecoveryLastAt: now,

        // Prevent other recovery workers from
        // immediately selecting this article.

        imageRecoveryNextAt: new Date(
          now.getTime() + HOUR_MS
        ),
      },
    },

    {
      // Updated Mongoose option.
      // Replaces deprecated new: true.

      returnDocument: 'after',

      runValidators: true,
    }
  ).lean()
}

// ==========================================
// SAVE SUCCESSFUL RECOVERY
// ==========================================

async function saveRecoveredImage(
  article,
  result
) {
  return NewsArticle.updateOne(
    {
      _id: article._id,

      status: 'published',

      imageRecoveryAttempts:
        article.imageRecoveryAttempts,

      ...missingImageFilter(),
    },

    {
      $set: {
        image: result.image,

        imageSource: result.imageSource,

        originalUrl:
          result.originalUrl ||
          article.originalUrl ||
          '',

        sourceUrl:
          result.sourceUrl ||
          article.sourceUrl ||
          '',

        imageRecoveryNextAt: null,

        imageRecoveryLastError: '',

        imageRecoveredAt: new Date(),
      },
    },

    {
      runValidators: true,
    }
  )
}

// ==========================================
// SAVE UNSUCCESSFUL ATTEMPT
// ==========================================

async function saveRecoveryFailure(
  article,
  result
) {
  const attempts =
    article.imageRecoveryAttempts || 1

  const exhausted =
    attempts >= MAX_ATTEMPTS

  const update = {
    imageRecoveryLastError:
      String(
        result.reason ||
        'Publisher image unavailable'
      ).slice(0, 500),

    imageRecoveryNextAt:
      exhausted
        ? null
        : getNextRetry(attempts),
  }

  // Preserve successfully decoded article URLs
  // even when the publisher image is unavailable.

  if (
    result.originalUrl &&
    !article.originalUrl
  ) {
    update.originalUrl =
      result.originalUrl
  }

  await NewsArticle.updateOne(
    {
      _id: article._id,

      status: 'published',

      imageRecoveryAttempts: attempts,

      ...missingImageFilter(),
    },

    {
      $set: update,
    },

    {
      runValidators: true,
    }
  )

  return exhausted
}

// ==========================================
// RUN IMAGE RECOVERY
// ==========================================

export async function runNewsImageRecovery() {
  if (!isEnabled()) {
    return
  }

  if (running) {
    console.log(
      '[Image Recovery] Previous cycle still running'
    )

    return
  }

  if (mongoose.connection.readyState !== 1) {
    console.warn(
      '[Image Recovery] MongoDB unavailable'
    )

    return
  }

  running = true

  const stats = {
    selected: 0,
    checked: 0,
    recovered: 0,
    unavailable: 0,
    exhausted: 0,
    skipped: 0,
    errors: 0,
  }

  try {
    console.log(
      '[Image Recovery] Starting cycle'
    )

    const articles = await NewsArticle.find(
      recoveryFilter(new Date())
    )
      .sort({
        imageRecoveryNextAt: 1,
        publishedAt: -1,
      })
      .select('_id')
      .limit(BATCH_SIZE)
      .lean()

    stats.selected = articles.length

    for (const item of articles) {
      let article = null

      try {
        article = await claimArticle(
          item._id
        )

        if (!article) {
          stats.skipped++
          continue
        }

        stats.checked++

        console.log(
          '[Image Recovery] Processing',
          {
            title: article.title,

            source: article.source,

            attempt:
              article.imageRecoveryAttempts,
          }
        )

        const result =
          await recoverArticleImage(article)

        if (result.success) {
          const update =
            await saveRecoveredImage(
              article,
              result
            )

          if (update.modifiedCount > 0) {
            stats.recovered++

            console.log(
              '[Image Recovery] Recovered',
              {
                source: article.source,

                image: result.image,
              }
            )

          } else {
            stats.skipped++
          }

        } else {
          const exhausted =
            await saveRecoveryFailure(
              article,
              result
            )

          stats.unavailable++

          if (exhausted) {
            stats.exhausted++
          }

          console.log(
            '[Image Recovery] Unavailable',
            {
              source: article.source,

              attempt:
                article.imageRecoveryAttempts,

              exhausted,

              reason: result.reason,
            }
          )
        }

      } catch (error) {
        stats.errors++

        console.error(
          '[Image Recovery] Article error:',
          error.message
        )

        if (article) {
          try {
            await saveRecoveryFailure(
              article,
              {
                reason: error.message,

                originalUrl:
                  article.originalUrl,
              }
            )

          } catch (updateError) {
            console.error(
              '[Image Recovery] Update failed:',
              updateError.message
            )
          }
        }

      } finally {
        await sleep(DELAY_MS)
      }
    }

    console.log(
      '[Image Recovery] Completed',
      stats
    )

    return stats

  } catch (error) {
    console.error(
      '[Image Recovery] Cycle failed:',
      error.message
    )

  } finally {
    running = false
  }
}

// ==========================================
// START AUTOMATIC SCHEDULER
// ==========================================

export function startNewsImageRecovery() {
  if (!isEnabled()) {
    console.log(
      '[Image Recovery] Disabled'
    )

    return
  }

  if (scheduler || startupTimer) {
    return
  }

  console.log(
    '[Image Recovery] Scheduler started',
    {
      intervalMinutes: INTERVAL_MINUTES,

      batchSize: BATCH_SIZE,

      maxAttempts: MAX_ATTEMPTS,
    }
  )

  // Delay the first cycle to reduce competition
  // with other backend startup jobs.

  startupTimer = setTimeout(() => {
    startupTimer = null

    void runNewsImageRecovery()

    scheduler = setInterval(() => {
      void runNewsImageRecovery()
    }, INTERVAL_MINUTES * 60 * 1000)

  }, 60 * 1000)
}

// ==========================================
// STOP SCHEDULER
// ==========================================

export function stopNewsImageRecovery() {
  if (startupTimer) {
    clearTimeout(startupTimer)

    startupTimer = null
  }

  if (scheduler) {
    clearInterval(scheduler)

    scheduler = null
  }

  console.log(
    '[Image Recovery] Scheduler stopped'
  )
}
