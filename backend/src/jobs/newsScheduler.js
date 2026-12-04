
import { updateLatestNews } from '../services/latestNews.service.js'
import { updateBreakingNews } from '../services/breakingNews.service.js'

import {
  reviewPendingNews,
  autoPublishNews,
} from '../services/newsVerification.service.js'

let latestTimer = null
let breakingTimer = null
let latestRunning = false
let breakingRunning = false

function getInterval(value, fallback) {
  const minutes = Number(value)

  return (
    Number.isFinite(minutes) && minutes > 0
      ? minutes
      : fallback
  ) * 60 * 1000
}

// Collect, translate, screen and publish articles.
async function runLatestNews() {
  if (latestRunning) return

  latestRunning = true

  try {
    console.log(
      '[News Scheduler] Updating latest articles...'
    )

    await updateLatestNews()

    console.log(
      '[News Scheduler] Screening pending articles...'
    )

    await reviewPendingNews()

    // Automatically publish eligible articles.
    if (process.env.NEWS_AUTO_PUBLISH === 'true') {
      console.log(
        '[News Scheduler] Publishing eligible articles...'
      )

      await autoPublishNews()
    }

    console.log(
      '[News Scheduler] Latest news cycle completed'
    )

  } catch (error) {
    console.error(
      '[News Scheduler] Latest news error:',
      error.message
    )
  } finally {
    latestRunning = false
  }
}

// Update verified Breaking News.
async function runBreakingNews() {
  if (breakingRunning) return

  breakingRunning = true

  try {
    await updateBreakingNews()

  } catch (error) {
    console.error(
      '[News Scheduler] Breaking news error:',
      error.message
    )
  } finally {
    breakingRunning = false
  }
}

// Start automatic news updates.
export function startNewsScheduler() {
  if (process.env.NEWS_AI_ENABLED !== 'true') {
    console.log('[News Scheduler] Disabled')
    return
  }

  if (latestTimer || breakingTimer) return

  const latestInterval = getInterval(
    process.env.LATEST_NEWS_INTERVAL_MINUTES,
    30
  )

  const breakingInterval = getInterval(
    process.env.BREAKING_NEWS_INTERVAL_MINUTES,
    5
  )

  console.log('[News Scheduler] Started')

  console.log(
    '[News Scheduler] Latest articles:',
    latestInterval / 60000,
    'minutes'
  )

  console.log(
    '[News Scheduler] Breaking news:',
    breakingInterval / 60000,
    'minutes'
  )

  console.log(
    '[News Scheduler] Auto publication:',
    process.env.NEWS_AUTO_PUBLISH === 'true'
      ? 'Enabled'
      : 'Disabled'
  )

  // Run immediately after server startup.
  void runLatestNews().then(runBreakingNews)

  // Schedule automatic latest news updates.
  latestTimer = setInterval(
    runLatestNews,
    latestInterval
  )

  // Schedule Breaking News updates.
  breakingTimer = setInterval(
    runBreakingNews,
    breakingInterval
  )
}

// Stop news scheduler.
export function stopNewsScheduler() {
  if (latestTimer) {
    clearInterval(latestTimer)
    latestTimer = null
  }

  if (breakingTimer) {
    clearInterval(breakingTimer)
    breakingTimer = null
  }

  console.log('[News Scheduler] Stopped')
}
