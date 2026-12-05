
import NewsArticle from '../models/newsArticle.model.js'
import BreakingNews from '../models/breakingNews.model.js'

import {
  fetchGoogleNews,
} from './googleNews.service.js'

import {
  analyzeNewsBatch,
  TARGET_ASSETS,
  normalizeSymbol,
  qualifiesForBreakingNews,
} from './newsTranslation.service.js'

import {
  screenNewsArticle,
  filterNewsCandidates,
  getBreakingPriority,
  getPublisherKey,
} from './newsVerification.service.js'

import {
  getGeminiUsage,
  runWithGeminiService,
} from './gemini.service.js'

import {
  enrichNewsImage,
  getFallbackImage,
} from './newsImage.service.js'

const GEMINI_SERVICE = 'breaking-news'

let isRunning = false
let nextQueryIndex = 0

const attemptedArticles = new Map()

// ==========================================
// BALANCED GLOBAL NEWS QUERIES
// ==========================================

const BREAKING_QUERIES = [
  {
    category: 'gold',

    query:
      '("gold price" OR XAUUSD OR "gold futures" OR "central bank gold") -travel -tourism -jewelry',
  },

  {
    category: 'forex',

    query:
      '("forex market" OR "US dollar" OR "Japanese yen" OR "currency market" OR EURUSD OR GBPUSD)',
  },

  {
    category: 'crypto',

    query:
      '("Bitcoin" OR "Ethereum" OR "crypto market" OR "crypto regulation" OR "crypto hack")',
  },

  {
    category: 'economy',

    query:
      '("Federal Reserve" OR "interest rate decision" OR "inflation data" OR "jobs report" OR "GDP" OR "central bank")',
  },

  {
    category: 'geopolitics',

    query:
      '("military escalation" OR "economic sanctions" OR "trade war" OR "tariffs" OR "ceasefire")',
  },

  {
    category: 'world',

    query:
      '("global financial crisis" OR "international conflict" OR "banking crisis" OR "oil supply disruption" OR "OPEC")',
  },
]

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

function getMaxAgeHours() {
  return getNumber(
    process.env.BREAKING_NEWS_MAX_AGE_HOURS || 24,
    24,
    1,
    24
  )
}

function getBatchSize() {
  return getNumber(
    process.env.BREAKING_NEWS_MAX_NEW_ARTICLES || 5,
    5,
    1,
    5
  )
}

function getFetchLimit() {
  return getNumber(
    process.env.BREAKING_NEWS_FETCH_LIMIT || 60,
    60,
    6,
    120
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

function isRecent(article) {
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
    age <= getMaxAgeHours() * 3600000
  )
}

function getTargetAssets(article) {
  const assets = Array.isArray(
    article.affectedAssets
  )
    ? article.affectedAssets
    : []

  return assets.filter(asset =>
    TARGET_ASSETS.has(
      normalizeSymbol(asset?.symbol)
    )
  )
}

function isEligibleBreakingNews(article) {
  return (
    article.status === 'published' &&
    isRecent(article) &&
    qualifiesForBreakingNews(article) &&
    screenNewsArticle(article).eligible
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
    Date.now() + 3600000
  )
}

// ==========================================
// GEMINI SERVICE QUOTA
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
      '[Breaking Discovery] Daily Gemini budget reached',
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
      '[Breaking Discovery] Gemini cooldown active'
    )

    return false
  }

  return true
}

// ==========================================
// FETCH GLOBAL NEWS
// ==========================================

async function fetchBreakingCandidates() {
  const fetchLimit = getFetchLimit()

  const orderedQueries = [
    ...BREAKING_QUERIES.slice(nextQueryIndex),
    ...BREAKING_QUERIES.slice(0, nextQueryIndex),
  ]

  nextQueryIndex =
    (nextQueryIndex + 1) %
    BREAKING_QUERIES.length

  const candidates = []

  let fetched = 0

  for (
    let index = 0;
    index < orderedQueries.length;
    index++
  ) {
    const item = orderedQueries[index]

    const perQueryLimit =
      Math.floor(
        fetchLimit / orderedQueries.length
      ) +
      (
        index <
        fetchLimit % orderedQueries.length
          ? 1
          : 0
      )

    try {
      const articles = await fetchGoogleNews({
        query: item.query,
        limit: perQueryLimit,
      })

      fetched += articles.length

      candidates.push(
        ...articles
          .filter(isRecent)
          .map(article => ({
            ...article,
            discoveryCategory: item.category,
          }))
      )

      console.log(
        `[Breaking Discovery] ${item.category}:`,
        {
          fetched: articles.length,
        }
      )

    } catch (error) {
      console.error(
        `[Breaking Discovery] ${item.category} RSS error:`,
        error.message
      )
    }
  }

  return {
    fetched,
    candidates,

    categoryOrder: orderedQueries.map(
      item => item.category
    ),
  }
}

// ==========================================
// BALANCE ALL CATEGORIES
// ==========================================

function balanceCandidates(
  articles,
  categoryOrder
) {
  const groups = new Map()

  for (const article of articles) {
    const category =
      article.discoveryCategory || 'world'

    if (!groups.has(category)) {
      groups.set(category, [])
    }

    groups.get(category).push(article)
  }

  const result = []

  while (true) {
    let added = false

    for (const category of categoryOrder) {
      const group = groups.get(category)

      if (group?.length) {
        result.push(group.shift())
        added = true
      }
    }

    if (!added) break
  }

  return result
}

// ==========================================
// SELECT NEW ARTICLES
// ==========================================


async function selectNewArticles(
  candidates,
  categoryOrder
) {
  clearExpiredAttempts()

  const screened = filterNewsCandidates(
    candidates,
    { breakingOnly: true }
  )

  const balanced = balanceCandidates(
    screened,
    categoryOrder
  )

  const recentArticles = await NewsArticle.find({
    createdAt: {
      $gte: new Date(
        Date.now() - 48 * 3600000
      ),
    },
  })
    .select('title link source sourceUrl createdAt')
    .lean()

  const existingTitles = new Set(
    recentArticles.map(article =>
      normalizeTitle(article.title)
    )
  )

  const existingLinks = new Set(
    recentArticles.map(article => article.link)
  )

  const seenTitles = new Set()
  const seenLinks = new Set()

  const publisherCounts = new Map()
  const recentPublisherCounts = new Map()

  const recentCutoff =
    Date.now() - 60 * 60 * 1000

  // Prefer publishers that have appeared
  // less frequently during the past hour.

  for (const article of recentArticles) {
    if (
      new Date(article.createdAt).getTime() <
      recentCutoff
    ) {
      continue
    }

    const publisher = getPublisherKey(article)

    recentPublisherCounts.set(
      publisher,
      (recentPublisherCounts.get(publisher) || 0) + 1
    )
  }

  const eligible = []

  for (const article of balanced) {
    const normalized = normalizeTitle(
      article.title
    )

    if (
      !normalized ||
      !article.link ||
      seenTitles.has(normalized) ||
      seenLinks.has(article.link) ||
      existingTitles.has(normalized) ||
      existingLinks.has(article.link) ||
      attemptedArticles.has(article.link)
    ) {
      continue
    }

    seenTitles.add(normalized)
    seenLinks.add(article.link)

    eligible.push(article)
  }

  // Preserve high-priority breaking events.
  // Prefer publisher diversity within
  // each priority group.

  eligible.sort((a, b) => {
    const priorityA = getBreakingPriority(a)
    const priorityB = getBreakingPriority(b)

    const highA = priorityA >= 80
    const highB = priorityB >= 80

    if (highA !== highB) {
      return highA ? -1 : 1
    }

    const publisherA = getPublisherKey(a)
    const publisherB = getPublisherKey(b)

    const countA =
      recentPublisherCounts.get(publisherA) || 0

    const countB =
      recentPublisherCounts.get(publisherB) || 0

    return countA - countB
  })

  const selected = []
  const selectedLinks = new Set()

  const MAX_PER_PUBLISHER = 2

  // First pass: one article per publisher.
  // Second pass: allow a second article.

  for (const limit of [1, MAX_PER_PUBLISHER]) {
    for (const article of eligible) {
      if (selected.length >= getBatchSize()) {
        break
      }

      if (selectedLinks.has(article.link)) {
        continue
      }

      const publisher = getPublisherKey(article)

      const count =
        publisherCounts.get(publisher) || 0

      if (count >= limit) {
        continue
      }

      const exists = await NewsArticle.exists({
        link: article.link,
      })

      if (exists) {
        continue
      }

      publisherCounts.set(
        publisher,
        count + 1
      )

      selectedLinks.add(article.link)
      selected.push(article)
    }

    if (selected.length >= getBatchSize()) {
      break
    }
  }

  console.log(
    '[Breaking Discovery] Selection',
    {
      received: candidates.length,

      eligible: screened.length,

      selected: selected.length,

      publishers:
        Object.fromEntries(publisherCounts),

      categories: selected.map(
        article => article.discoveryCategory
      ),
    }
  )

  return selected
}


// ==========================================
// ENRICH NEWS IMAGE
// ==========================================

async function prepareArticleImage(article) {
  try {
    const enriched = await enrichNewsImage(
      article
    )

    console.log(
      '[Breaking Discovery] Image prepared',
      {
        source: enriched.source,
        category: enriched.category,
        imageSource: enriched.imageSource,
      }
    )

    return enriched

  } catch (error) {
    console.warn(
      '[Breaking Discovery] Image enrichment failed:',
      error.message
    )

    return {
      ...article,

      image: getFallbackImage(
        article.category
      ),

      imageSource: 'fallback',
    }
  }
}

// ==========================================
// SAVE ANALYZED ARTICLES
// ==========================================

async function saveAnalyzedArticles(articles) {
  let saved = 0
  let published = 0
  let breakingCandidates = 0

  for (const article of articles) {
    try {
      const screening = screenNewsArticle(
        article
      )

      const canPublish =
        process.env.NEWS_AUTO_PUBLISH === 'true' &&
        screening.eligible

      // Retrieve publisher image only for
      // articles approved for publishing.

      const enrichedArticle = canPublish
        ? await prepareArticleImage(article)
        : article

      // Remove temporary discovery metadata.

      const {
        discoveryCategory,
        ...articleToSave
      } = enrichedArticle

      const result = await NewsArticle.updateOne(
        {
          link: article.link,
        },

        {
          $setOnInsert: {
            ...articleToSave,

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
          runValidators: true,
        }
      )

      if (!result.upsertedCount) {
        continue
      }

      saved++

      if (canPublish) {
        published++
      }

      if (
        canPublish &&
        screening.breakingCandidate
      ) {
        breakingCandidates++

        console.log(
          '[Breaking Discovery] High-impact event:',
          {
            category: article.category,

            title:
              article.titleKm ||
              article.title,

            assets: article.affectedAssets,

            imageSource:
              enrichedArticle.imageSource,
          }
        )
      }

    } catch (error) {
      if (error.code === 11000) {
        continue
      }

      console.error(
        '[Breaking Discovery] Save error:',
        error.message
      )
    }
  }

  return {
    saved,
    published,
    breakingCandidates,
  }
}

// ==========================================
// BREAKING NEWS DISCOVERY
// ==========================================

async function discoverBreakingNews() {
  const emptyResult = {
    fetched: 0,
    analyzed: 0,
    saved: 0,
    published: 0,
    breakingCandidates: 0,
    geminiRequests: 0,
  }

  if (
    process.env.NEWS_AI_ENABLED !== 'true' ||
    process.env.BREAKING_NEWS_FETCH_ENABLED !== 'true'
  ) {
    return emptyResult
  }

  if (!(await canUseGemini())) {
    return emptyResult
  }

  console.log(
    '[Breaking Discovery] Fetching global market news...'
  )

  const {
    fetched,
    candidates,
    categoryOrder,
  } = await fetchBreakingCandidates()

  const selected = await selectNewArticles(
    candidates,
    categoryOrder
  )

  if (!selected.length) {
    console.log(
      '[Breaking Discovery] No new eligible articles'
    )

    return {
      ...emptyResult,
      fetched,
    }
  }

  if (!(await canUseGemini())) {
    return {
      ...emptyResult,
      fetched,
    }
  }

  console.log('[Breaking Discovery] Batch request', {
    service: GEMINI_SERVICE,
    articles: selected.length,
    geminiRequests: 1,

    categories: selected.map(
      article => article.discoveryCategory
    ),
  })

  try {
    // Associate Gemini requests with the
    // Breaking News service quota.

    const analyzedArticles =
      await runWithGeminiService(
        GEMINI_SERVICE,
        () => analyzeNewsBatch(selected)
      )

    for (const article of selected) {
      markAttempted(article)
    }

    // Preserve RSS publisher metadata before
    // retrieving the original news image.

    const originalArticles = new Map(
      selected.map(article => [
        article.link,
        article,
      ])
    )

    const articlesWithMetadata =
      analyzedArticles.map(article => {
        const original =
          originalArticles.get(article.link)

        return {
          ...article,

          sourceUrl:
            original?.sourceUrl ||
            article.sourceUrl ||
            '',

          image:
            original?.image ||
            article.image ||
            '',

          originalUrl:
            original?.originalUrl ||
            article.originalUrl ||
            '',

          discoveryCategory:
            original?.discoveryCategory ||
            article.discoveryCategory,
        }
      })

    const result = await saveAnalyzedArticles(
      articlesWithMetadata
    )

    const stats = {
      fetched,

      analyzed: analyzedArticles.length,

      saved: result.saved,

      published: result.published,

      breakingCandidates:
        result.breakingCandidates,

      geminiRequests: 1,
    }

    console.log(
      '[Breaking Discovery] Completed',
      stats
    )

    return stats

  } catch (error) {
    const isQuotaError =
      error.status === 429 ||
      error.code === 429 ||
      /429|RESOURCE_EXHAUSTED/i.test(
        String(error.message || '')
      )

    if (isQuotaError) {
      console.warn(
        '[Breaking Discovery] Gemini quota reached'
      )

    } else {
      for (const article of selected) {
        markAttempted(article)
      }
    }

    console.error(
      '[Breaking Discovery] Batch error:',
      error.message
    )

    return {
      ...emptyResult,
      fetched,
      batchAttempts: 1,
      error: error.message,
    }
  }
}

// ==========================================
// UPDATE ACTIVE BREAKING NEWS
// ==========================================

export async function updateBreakingNews() {
  if (isRunning) {
    return { skipped: true }
  }

  isRunning = true

  let saved = 0
  let skipped = 0
  let discovery = null

  try {
    console.log(
      '[Breaking News] Starting global market update...'
    )

    try {
      discovery = await discoverBreakingNews()

    } catch (error) {
      console.error(
        '[Breaking Discovery] Failed:',
        error.message
      )
    }

    const now = new Date()

    const cutoff = new Date(
      Date.now() -
      getMaxAgeHours() * 3600000
    )

    const articles = await NewsArticle.find({
      breakingCandidate: true,
      impactLevel: 'high',
      status: 'published',

      publishedAt: {
        $gte: cutoff,
        $lte: now,
      },
    })
      .sort({
        publishedAt: -1,
      })
      .limit(500)
      .lean()

    const activeArticleIds = []

    const categoryCounts = {}

    for (const article of articles) {
      if (!isEligibleBreakingNews(article)) {
        skipped++
        continue
      }

      const expiresAt = new Date(
        new Date(article.publishedAt).getTime() +
        getMaxAgeHours() * 3600000
      )

      if (expiresAt <= now) {
        skipped++
        continue
      }

      const result = await BreakingNews.updateOne(
        {
          articleId: article._id,
        },

        {
          $set: {
            priority: getBreakingPriority(article),
            isActive: true,
            expiresAt,
          },

          $setOnInsert: {
            articleId: article._id,
            telegramSent: false,
          },
        },

        {
          upsert: true,
          runValidators: true,
        }
      )

      activeArticleIds.push(article._id)

      categoryCounts[article.category] =
        (categoryCounts[article.category] || 0) + 1

      if (result.upsertedCount > 0) {
        saved++

        console.log(
          '[Breaking News] New AI-assessed event:',
          {
            category: article.category,

            title:
              article.titleKm ||
              article.title,

            assets: getTargetAssets(article),

            imageSource:
              article.imageSource || '',
          }
        )
      }
    }

    // Deactivate expired or ineligible events.

    await BreakingNews.updateMany(
      {
        isActive: true,

        $or: [
          {
            expiresAt: { $lte: now },
          },

          {
            articleId: {
              $nin: activeArticleIds,
            },
          },
        ],
      },

      {
        $set: {
          isActive: false,
        },
      }
    )

    const stats = {
      checked: articles.length,
      saved,
      skipped,
      activeCount: activeArticleIds.length,
      categoryCounts,
      discovery,
    }

    console.log(
      '[Breaking News] Completed',
      stats
    )

    return stats

  } catch (error) {
    console.error(
      '[Breaking News] Error:',
      error.message
    )

    throw error

  } finally {
    isRunning = false
  }
}
