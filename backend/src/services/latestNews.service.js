
import NewsArticle from '../models/newsArticle.model.js'

import {
  fetchGoogleNews,
} from './googleNews.service.js'

import {
  analyzeNewsBatch,
} from './newsTranslation.service.js'

import {
  filterNewsCandidates,
  screenNewsArticle,
} from './newsVerification.service.js'

import {
  getGeminiUsage,
  runWithGeminiService,
} from './gemini.service.js'

const GEMINI_SERVICE = 'latest-news'

// ==========================================
// NEWS SEARCH QUERIES
// ==========================================

const NEWS_QUERIES = [
  {
    category: 'gold',

    query:
      '("gold price" OR XAUUSD OR "gold futures" OR "gold market") -tourism -travel -jewelry',
  },

  {
    category: 'crypto',

    query:
      '("Bitcoin" OR "Ethereum" OR "cryptocurrency market" OR "crypto regulation")',
  },

  {
    category: 'forex',

    query:
      '("forex market" OR "US dollar" OR "currency market")',
  },

  {
    category: 'economy',

    query:
      '("Federal Reserve" OR "interest rates" OR "inflation" OR "global economy")',
  },

  {
    category: 'geopolitics',

    query:
      '("geopolitical tensions" OR "economic sanctions" OR "global trade")',
  },

  {
    category: 'technology',

    query:
      '("artificial intelligence" OR "NVIDIA" OR "technology industry")',
  },

  {
    category: 'cybersecurity',

    query:
      '("cyberattack" OR "data breach" OR "cryptocurrency hack")',
  },

  {
    category: 'world',

    query:
      '("international news" OR "global economic crisis" OR "international relations")',
  },
]

let isRunning = false
let nextQueryIndex = 0

const attemptedArticles = new Map()

// ==========================================
// CONFIGURATION
// ==========================================

function getNumber(value, fallback, min, max) {
  const number = Number(value)

  return Number.isFinite(number)
    ? Math.max(
        min,
        Math.min(max, Math.floor(number))
      )
    : fallback
}

function getBatchSize() {
  return getNumber(
    process.env.NEWS_MAX_NEW_ARTICLES || 5,
    5,
    1,
    5
  )
}

function getPerCategoryLimit() {
  return getNumber(
    process.env.LATEST_NEWS_FETCH_PER_CATEGORY || 10,
    10,
    1,
    20
  )
}

// ==========================================
// NORMALIZATION
// ==========================================

function normalizeTitle(title) {
  return String(title || '')
    .replace(/\s+-\s+[^-]+$/, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isRelevantArticle(article) {
  const title = String(
    article?.title || ''
  ).toLowerCase()

  if (
    !title.trim() ||
    !article?.link ||
    !article?.source
  ) {
    return false
  }

  const irrelevantPatterns = [
    /\bgold-guide\b/i,
    /\btravel guide\b/i,
    /\btour package\b/i,
    /\bcultural journey\b/i,
    /\bjewelry sale\b/i,
    /\bjewellery sale\b/i,
    /\bhoroscope\b/i,
    /\bcoupon code\b/i,
    /\bcelebrity gossip\b/i,
    /\bshopping deals\b/i,
    /\bpress release distribution\b/i,
    /\bsponsored content\b/i,
    /\badvertorial\b/i,
  ]

  return !irrelevantPatterns.some(
    pattern => pattern.test(title)
  )
}

function isRecentArticle(article) {
  if (!article?.publishedAt) {
    return false
  }

  const timestamp = new Date(
    article.publishedAt
  ).getTime()

  if (!Number.isFinite(timestamp)) {
    return false
  }

  const age = Date.now() - timestamp

  return (
    age >= 0 &&
    age <= 24 * 60 * 60 * 1000
  )
}

// ==========================================
// TEMPORARY ATTEMPT CACHE
// ==========================================

function clearExpiredAttempts() {
  const now = Date.now()

  for (const [link, expiresAt] of attemptedArticles) {
    if (expiresAt <= now) {
      attemptedArticles.delete(link)
    }
  }
}

function markAttempted(article) {
  attemptedArticles.set(
    article.link,
    Date.now() + 60 * 60 * 1000
  )
}

// ==========================================
// BALANCE NEWS CATEGORIES
// ==========================================

function interleaveArticles(groups) {
  const result = []

  const maxLength = Math.max(
    0,
    ...groups.map(group => group.length)
  )

  for (
    let index = 0;
    index < maxLength;
    index++
  ) {
    for (const group of groups) {
      if (group[index]) {
        result.push(group[index])
      }
    }
  }

  return result
}

// ==========================================
// CHECK GEMINI SERVICE QUOTA
// ==========================================

async function canUseGemini() {
  const usage = await getGeminiUsage(
    GEMINI_SERVICE
  )

  if (
    usage.remaining <= 0 ||
    usage.globalRemaining <= 0
  ) {
    console.log(
      '[Latest News] Daily Gemini budget reached',
      {
        service: GEMINI_SERVICE,
        used: usage.used,
        limit: usage.limit,
        globalUsed: usage.globalUsed,
        globalLimit: usage.globalLimit,
      }
    )

    return false
  }

  if (
    usage.blockedUntil &&
    new Date(usage.blockedUntil).getTime() >
      Date.now()
  ) {
    console.log(
      '[Latest News] Gemini cooldown active'
    )

    return false
  }

  return true
}

// ==========================================
// FETCH ALL NEWS CATEGORIES
// ==========================================

async function fetchLatestCandidates() {
  let fetched = 0
  let skipped = 0

  const articleGroups = []

  const orderedQueries = [
    ...NEWS_QUERIES.slice(nextQueryIndex),
    ...NEWS_QUERIES.slice(0, nextQueryIndex),
  ]

  nextQueryIndex =
    (nextQueryIndex + 1) %
    NEWS_QUERIES.length

  for (const item of orderedQueries) {
    try {
      const articles = await fetchGoogleNews({
        query: item.query,

        limit: getPerCategoryLimit(),
      })

      fetched += articles.length

      const relevantArticles = articles.filter(
        article =>
          isRelevantArticle(article) &&
          isRecentArticle(article)
      )

      skipped +=
        articles.length -
        relevantArticles.length

      // Reject unsuitable publishers before AI.

      const screened = filterNewsCandidates(
        relevantArticles,
        { breakingOnly: false }
      )

      skipped +=
        relevantArticles.length -
        screened.length

      articleGroups.push(screened)

      console.log(
        `[Latest News] ${item.category}:`,
        {
          fetched: articles.length,
          eligible: screened.length,
        }
      )

    } catch (error) {
      console.error(
        `[Latest News] ${item.category} fetch error:`,
        error.message
      )
    }
  }

  // Preserve category diversity.

  const candidates = interleaveArticles(
    articleGroups
  )

  return {
    fetched,
    skipped,
    candidates,
  }
}

// ==========================================
// SELECT NEW UNIQUE ARTICLES
// ==========================================

async function selectNewArticles(candidates) {
  clearExpiredAttempts()

  let skipped = 0

  const recentArticles = await NewsArticle.find({
    createdAt: {
      $gte: new Date(
        Date.now() - 48 * 60 * 60 * 1000
      ),
    },
  })
    .select('title link')
    .lean()

  const existingTitles = new Set(
    recentArticles.map(article =>
      normalizeTitle(article.title)
    )
  )

  const existingLinks = new Set(
    recentArticles.map(article =>
      article.link
    )
  )

  const batchTitles = new Set()
  const batchLinks = new Set()

  const selected = []

  for (const article of candidates) {
    if (selected.length >= getBatchSize()) {
      break
    }

    const normalized = normalizeTitle(
      article.title
    )

    if (
      !normalized ||
      !article.link ||
      existingTitles.has(normalized) ||
      existingLinks.has(article.link) ||
      batchTitles.has(normalized) ||
      batchLinks.has(article.link) ||
      attemptedArticles.has(article.link)
    ) {
      skipped++
      continue
    }

    const exists = await NewsArticle.exists({
      link: article.link,
    })

    if (exists) {
      skipped++
      continue
    }

    batchTitles.add(normalized)
    batchLinks.add(article.link)

    selected.push(article)
  }

  console.log('[Latest News] Selection', {
    candidates: candidates.length,
    selected: selected.length,
    skipped,
  })

  return {
    selected,
    skipped,
  }
}

// ==========================================
// SAVE ANALYZED ARTICLES
// ==========================================

async function saveAnalyzedArticles(articles) {
  let saved = 0
  let published = 0
  let breakingCandidates = 0
  let skipped = 0

  for (const article of articles) {
    try {
      const screening = screenNewsArticle(
        article
      )

      const canPublish =
        process.env.NEWS_AUTO_PUBLISH === 'true' &&
        screening.eligible

      const result = await NewsArticle.updateOne(
        {
          link: article.link,
        },

        {
          $setOnInsert: {
            ...article,

            status: canPublish
              ? 'published'
              : 'draft',

            verified: false,

            breakingCandidate:
              screening.breakingCandidate,
          },
        },

        {
          upsert: true,
        }
      )

      if (result.upsertedCount === 0) {
        skipped++
        continue
      }

      saved++

      if (canPublish) {
        published++

        console.log(
          '[Latest News] Published:',
          article.titleKm || article.title
        )

      } else {
        console.log(
          '[Latest News] Saved as draft:',
          article.titleKm || article.title
        )
      }

      if (
        canPublish &&
        screening.breakingCandidate
      ) {
        breakingCandidates++

        console.log(
          '[Latest News] Breaking candidate:',
          article.title
        )
      }

    } catch (error) {
      skipped++

      if (error.code === 11000) {
        continue
      }

      console.error(
        '[Latest News] Save error:',
        error.message
      )
    }
  }

  return {
    saved,
    published,
    breakingCandidates,
    skipped,
  }
}

// ==========================================
// AUTOMATIC LATEST NEWS UPDATE
// ==========================================

export async function updateLatestNews() {
  if (isRunning) {
    return { skipped: true }
  }

  if (process.env.NEWS_AI_ENABLED !== 'true') {
    return { disabled: true }
  }

  isRunning = true

  let fetched = 0
  let skipped = 0

  let selected = []

  const emptyResult = {
    fetched: 0,
    analyzed: 0,
    saved: 0,
    published: 0,
    breakingCandidates: 0,
    skipped: 0,
    geminiRequests: 0,
  }

  try {
    console.log(
      '[Latest News] Starting batch update...'
    )

    // Check Latest News and global Gemini quotas.

    if (!(await canUseGemini())) {
      return emptyResult
    }

    const collection =
      await fetchLatestCandidates()

    fetched = collection.fetched
    skipped = collection.skipped

    const selection =
      await selectNewArticles(
        collection.candidates
      )

    selected = selection.selected

    skipped += selection.skipped

    if (!selected.length) {
      console.log(
        '[Latest News] No new eligible articles'
      )

      return {
        ...emptyResult,
        fetched,
        skipped,
      }
    }

    // Recheck quota before requesting Gemini.

    if (!(await canUseGemini())) {
      return {
        ...emptyResult,
        fetched,
        skipped,
      }
    }

    console.log(
      '[Latest News] Batch request',
      {
        service: GEMINI_SERVICE,
        articles: selected.length,
        geminiRequests: 1,
      }
    )

    let analyzedArticles

    try {
      // IMPORTANT:
      // Associate this Gemini request with the
      // Latest News service quota.

      analyzedArticles =
        await runWithGeminiService(
          GEMINI_SERVICE,
          () => analyzeNewsBatch(selected)
        )

    } catch (error) {
      const isQuotaError =
        error.status === 429 ||
        error.code === 429 ||
        /429|RESOURCE_EXHAUSTED/i.test(
          String(error.message || '')
        )

      if (isQuotaError) {
        console.warn(
          '[Latest News] Gemini quota reached'
        )

      } else {
        // Avoid repeatedly processing failed responses.

        for (const article of selected) {
          markAttempted(article)
        }
      }

      console.error(
        '[Latest News] Batch analysis error:',
        error.message
      )

      return {
        ...emptyResult,
        fetched,
        skipped,
        batchAttempts: 1,
        error: error.message,
      }
    }

    // Prevent repeated AI analysis of invalid
    // or incomplete batch results.

    for (const article of selected) {
      markAttempted(article)
    }

    skipped +=
      selected.length -
      analyzedArticles.length

    const result =
      await saveAnalyzedArticles(
        analyzedArticles
      )

    const stats = {
      fetched,

      analyzed: analyzedArticles.length,

      saved: result.saved,

      published: result.published,

      breakingCandidates:
        result.breakingCandidates,

      skipped:
        skipped + result.skipped,

      geminiRequests: 1,
    }

    console.log(
      '[Latest News] Update completed',
      stats
    )

    return stats

  } catch (error) {
    console.error(
      '[Latest News] Update failed:',
      error.message
    )

    throw error

  } finally {
    isRunning = false
  }
}
