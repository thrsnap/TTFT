
import Parser from 'rss-parser'

import {
  isTrustedSource,
} from './newsVerification.service.js'

// ==========================================
// RSS PARSER CONFIGURATION
// ==========================================

const parser = new Parser({
  timeout: 20000,

  customFields: {
    item: [
      ['source', 'rawSource', {
        keepArray: true,
      }],

      ['media:content', 'mediaContent', {
        keepArray: true,
      }],

      ['media:thumbnail', 'mediaThumbnail', {
        keepArray: true,
      }],

      ['media:group', 'mediaGroup', {
        keepArray: true,
      }],

      'content:encoded',
    ],
  },
})

// ==========================================
// REQUEST MANAGEMENT CONFIGURATION
// ==========================================

const RSS_CACHE = new Map()

const RSS_PENDING = new Map()

const MAX_CACHE_ENTRIES = 100

const RSS_CACHE_TTL_MS =
  5 * 60 * 1000

const RSS_STALE_TTL_MS =
  30 * 60 * 1000

const RSS_MIN_INTERVAL_MS = 3000

const RSS_COOLDOWN_MS =
  15 * 60 * 1000

let rssQueue = Promise.resolve()

let lastRequestAt = 0

let blockedUntil = 0

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ==========================================
// CLEAN EXPIRED RSS CACHE
// ==========================================

function cleanRssCache() {
  const now = Date.now()

  for (const [key, entry] of RSS_CACHE) {
    if (
      now - entry.cachedAt >
      RSS_STALE_TTL_MS
    ) {
      RSS_CACHE.delete(key)
    }
  }

  while (
    RSS_CACHE.size > MAX_CACHE_ENTRIES
  ) {
    const oldestKey =
      RSS_CACHE.keys().next().value

    RSS_CACHE.delete(oldestKey)
  }
}

// ==========================================
// DETECT HTTP 429
// ==========================================

function isRateLimitError(error) {
  return (
    Number(error?.status) === 429 ||

    Number(error?.statusCode) === 429 ||

    Number(error?.response?.status) === 429 ||

    /\b429\b|too many requests/i.test(
      String(error?.message || '')
    )
  )
}

// ==========================================
// READ RETRY-AFTER HEADER
// ==========================================

function getRetryAfterMs(error) {
  const value =
    error?.response?.headers?.get?.('retry-after') ||
    error?.response?.headers?.['retry-after'] ||
    error?.headers?.['retry-after']

  if (!value) {
    return 0
  }

  const seconds = Number(value)

  if (
    Number.isFinite(seconds) &&
    seconds >= 0
  ) {
    return seconds * 1000
  }

  const timestamp = Date.parse(value)

  if (Number.isFinite(timestamp)) {
    return Math.max(
      0,
      timestamp - Date.now()
    )
  }

  return 0
}

// ==========================================
// READ RSS CACHE
// ==========================================

function getCachedFeed(
  url,
  allowStale = false
) {
  const cached = RSS_CACHE.get(url)

  if (!cached) {
    return null
  }

  const maxAge = allowStale
    ? RSS_STALE_TTL_MS
    : RSS_CACHE_TTL_MS

  if (
    Date.now() - cached.cachedAt >
    maxAge
  ) {
    return null
  }

  return cached.feed
}

// ==========================================
// SHARED RSS REQUEST QUEUE
// ==========================================

async function requestGoogleFeed(url) {
  cleanRssCache()

  // Return a fresh cached feed.

  const cached = getCachedFeed(url)

  if (cached) {
    console.log(
      '[Google RSS] Cache HIT'
    )

    return cached
  }

  // Avoid sending duplicate requests
  // for the same RSS URL.

  if (RSS_PENDING.has(url)) {
    console.log(
      '[Google RSS] Joining existing request'
    )

    return RSS_PENDING.get(url)
  }

  // Serialize requests from Latest News
  // and Breaking News.

  const task = rssQueue.then(async () => {
    const existing = getCachedFeed(url)

    if (existing) {
      return existing
    }

    // Respect Google's rate limit cooldown.

    if (Date.now() < blockedUntil) {
      const stale = getCachedFeed(
        url,
        true
      )

      console.warn(
        '[Google RSS] Cooldown active',
        {
          remainingSeconds: Math.ceil(
            (blockedUntil - Date.now()) /
            1000
          ),

          usingCache: Boolean(stale),
        }
      )

      return stale || {
        items: [],
      }
    }

    // Space outgoing RSS requests.

    const waitTime = Math.max(
      0,

      RSS_MIN_INTERVAL_MS -
        (Date.now() - lastRequestAt)
    )

    if (waitTime > 0) {
      await sleep(waitTime)
    }

    lastRequestAt = Date.now()

    try {
      console.log(
        '[Google RSS] Fetching fresh feed'
      )

      const feed = await parser.parseURL(
        url
      )

      // Store successful responses.

      RSS_CACHE.set(url, {
        feed,

        cachedAt: Date.now(),
      })

      cleanRssCache()

      return feed

    } catch (error) {
      const rateLimited =
        isRateLimitError(error)

      if (rateLimited) {
        const cooldown = Math.max(
          RSS_COOLDOWN_MS,

          getRetryAfterMs(error)
        )

        blockedUntil =
          Date.now() + cooldown

        console.warn(
          '[Google RSS] HTTP 429 detected',
          {
            cooldownMinutes:
              Math.ceil(cooldown / 60000),

            resumeAt:
              new Date(
                blockedUntil
              ).toISOString(),
          }
        )
      }

      // Use a previously cached feed
      // when the current request fails.

      const stale = getCachedFeed(
        url,
        true
      )

      if (stale) {
        console.warn(
          '[Google RSS] Using cached feed'
        )

        return stale
      }

      // Do not retry immediately after
      // receiving HTTP 429.

      if (rateLimited) {
        return {
          items: [],
        }
      }

      throw error
    }
  })

  // Keep the queue operational if
  // an individual request fails.

  rssQueue = task.catch(() => {})

  RSS_PENDING.set(url, task)

  try {
    return await task

  } finally {
    RSS_PENDING.delete(url)
  }
}

// ==========================================
// VALIDATE URL
// ==========================================

function safeUrl(value) {
  if (
    typeof value !== 'string' ||
    !value.trim()
  ) {
    return ''
  }

  try {
    const url = new URL(
      value.trim()
    )

    if (
      !['https:', 'http:'].includes(
        url.protocol
      ) ||

      url.username ||

      url.password
    ) {
      return ''
    }

    return url.href

  } catch {
    return ''
  }
}

// ==========================================
// EXTRACT ORIGINAL RSS SOURCE
// ==========================================

function getSourceObject(item) {
  const source =
    item.rawSource ||
    item.source

  return Array.isArray(source)
    ? source[0]
    : source
}

function extractSource(item) {
  const source = getSourceObject(item)

  const value =
    typeof source === 'string'
      ? source
      : source?._ ||
        source?.name ||
        ''

  const normalized = String(value)
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()

  if (normalized) {
    return normalized
  }

  // Compatibility fallback for missing
  // RSS publisher metadata.

  const title = String(
    item.title || ''
  )

  const separator =
    title.lastIndexOf(' - ')

  if (separator !== -1) {
    return title
      .slice(separator + 3)
      .trim() || 'Google News'
  }

  return 'Google News'
}

function extractSourceUrl(item) {
  const source = getSourceObject(item)

  return safeUrl(
    source?.$?.url ||
    source?.url ||
    ''
  )
}

// ==========================================
// EXTRACT RSS IMAGES
// ==========================================

function extractMediaUrl(media) {
  if (!media) {
    return ''
  }

  if (Array.isArray(media)) {
    for (const entry of media) {
      const image =
        extractMediaUrl(entry)

      if (image) {
        return image
      }
    }

    return ''
  }

  const type =
    media?.$?.type ||
    media?.type

  const medium =
    media?.$?.medium ||
    media?.medium

  if (
    type &&
    !String(type).startsWith('image/')
  ) {
    return ''
  }

  if (
    medium &&
    medium !== 'image'
  ) {
    return ''
  }

  return safeUrl(
    media?.$?.url ||
    media?.url ||
    ''
  )
}

// ==========================================
// EXTRACT HTML IMAGE
// ==========================================

function extractHtmlImage(html) {
  if (typeof html !== 'string') {
    return ''
  }

  const match = html.match(
    /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i
  )

  return safeUrl(
    match?.[1]?.replace(
      /&amp;/g,
      '&'
    ) || ''
  )
}

// ==========================================
// EXTRACT ARTICLE IMAGE
// ==========================================

function extractImage(item) {
  // 1. RSS enclosure.

  if (
    item.enclosure?.url &&

    item.enclosure?.type?.startsWith(
      'image/'
    )
  ) {
    const image = safeUrl(
      item.enclosure.url
    )

    if (image) {
      return image
    }
  }

  // 2. RSS thumbnail.

  const thumbnail = extractMediaUrl(
    item.mediaThumbnail ||
    item['media:thumbnail']
  )

  if (thumbnail) {
    return thumbnail
  }

  // 3. RSS media content.

  const mediaImage = extractMediaUrl(
    item.mediaContent ||
    item['media:content']
  )

  if (mediaImage) {
    return mediaImage
  }

  // 4. RSS media groups.

  const rawGroups =
    item.mediaGroup ||
    item['media:group']

  const groups = Array.isArray(rawGroups)
    ? rawGroups
    : [rawGroups]

  for (const group of groups) {
    const image =
      extractMediaUrl(
        group?.['media:thumbnail']
      ) ||

      extractMediaUrl(
        group?.['media:content']
      )

    if (image) {
      return image
    }
  }

  // 5. HTML image.

  const htmlFields = [
    item['content:encoded'],

    item.content,

    item.description,
  ]

  for (const html of htmlFields) {
    const image =
      extractHtmlImage(html)

    if (image) {
      return image
    }
  }

  return ''
}

// ==========================================
// NORMALIZE PUBLICATION DATE
// ==========================================

function normalizeDate(value) {
  if (!value) {
    return null
  }

  const timestamp =
    Date.parse(value)

  if (!Number.isFinite(timestamp)) {
    return null
  }

  return new Date(
    timestamp
  ).toISOString()
}

// ==========================================
// CHECK ARTICLE AGE
// ==========================================

function isRecentArticle(article) {
  const timestamp = Date.parse(
    article.publishedAt
  )

  if (!Number.isFinite(timestamp)) {
    return false
  }

  const age =
    Date.now() - timestamp

  return (
    age >= 0 &&

    age <= 24 * 60 * 60 * 1000
  )
}

// ==========================================
// REMOVE DUPLICATE RSS LINKS
// ==========================================

function removeDuplicates(articles) {
  const links = new Set()

  return articles.filter(article => {
    if (links.has(article.link)) {
      return false
    }

    links.add(article.link)

    return true
  })
}

// ==========================================
// COUNT PUBLISHERS
// ==========================================

function countPublishers(articles) {
  const publishers = new Map()

  for (const article of articles) {
    const source =
      article.source || 'Unknown'

    publishers.set(
      source,

      (publishers.get(source) || 0) + 1
    )
  }

  return Object.fromEntries(
    publishers
  )
}

// ==========================================
// GOOGLE RSS SERVICE STATUS
// ==========================================

export function getGoogleNewsStatus() {
  cleanRssCache()

  return {
    cacheEntries:
      RSS_CACHE.size,

    pendingRequests:
      RSS_PENDING.size,

    cacheMinutes:
      RSS_CACHE_TTL_MS / 60000,

    staleCacheMinutes:
      RSS_STALE_TTL_MS / 60000,

    minimumRequestIntervalMs:
      RSS_MIN_INTERVAL_MS,

    rateLimited:
      Date.now() < blockedUntil,

    blockedUntil:
      Date.now() < blockedUntil
        ? new Date(
            blockedUntil
          ).toISOString()
        : null,

    cooldownRemainingSeconds:
      Math.max(
        0,

        Math.ceil(
          (blockedUntil - Date.now()) /
          1000
        )
      ),
  }
}

// ==========================================
// GOOGLE NEWS RSS
// ==========================================

export async function fetchGoogleNews({
  query = 'bitcoin OR gold OR cryptocurrency',

  limit = 30,
} = {}) {

  const requestedLimit =
    Number(limit)

  const safeLimit =
    Number.isFinite(requestedLimit)

      ? Math.max(
          1,

          Math.min(
            100,

            Math.floor(requestedLimit)
          )
        )

      : 30

  const normalizedQuery = String(
    query ||
    'bitcoin OR gold OR cryptocurrency'
  )
    .replace(/\s+/g, ' ')
    .trim()

  // Construct the Google News RSS URL.

  const url = new URL(
    'https://news.google.com/rss/search'
  )

  url.searchParams.set(
    'q',

    `${normalizedQuery} when:1d`
  )

  url.searchParams.set(
    'hl',
    'en-US'
  )

  url.searchParams.set(
    'gl',
    'US'
  )

  url.searchParams.set(
    'ceid',
    'US:en'
  )

  // ========================================
  // FETCH THROUGH SHARED QUEUE
  // ========================================

  const feed = await requestGoogleFeed(
    url.href
  )

  const items = Array.isArray(feed?.items)
    ? feed.items
    : []

  if (!items.length) {
    console.log(
      '[Google News] No RSS items available',
      {
        query: normalizedQuery,

        rateLimited:
          Date.now() < blockedUntil,
      }
    )

    return []
  }

  // ========================================
  // NORMALIZE AVAILABLE RSS ARTICLES
  // ========================================

  const normalizedArticles = items
    .filter(item =>
      item.title &&

      safeUrl(item.link)
    )

    .map(item => ({
      title:
        String(item.title).trim(),

      link:
        safeUrl(item.link),

      source:
        extractSource(item),

      sourceUrl:
        extractSourceUrl(item),

      publishedAt:
        normalizeDate(
          item.isoDate ||
          item.pubDate
        ),

      image:
        extractImage(item),
    }))

    .filter(article =>
      article.publishedAt &&

      isRecentArticle(article)
    )

  const uniqueArticles =
    removeDuplicates(
      normalizedArticles
    )

  // ========================================
  // FILTER TRUSTED PUBLISHERS FIRST
  // ========================================

  const trustedArticles = []

  const rejectedArticles = []

  for (const article of uniqueArticles) {
    if (
      isTrustedSource(
        article.source,

        article.sourceUrl
      )
    ) {
      trustedArticles.push(article)

    } else {
      rejectedArticles.push(article)
    }
  }

  // ========================================
  // SORT AND APPLY COLLECTION LIMIT
  // ========================================

  const articles = trustedArticles

    .sort((a, b) =>
      Date.parse(b.publishedAt) -
      Date.parse(a.publishedAt)
    )

    .slice(0, safeLimit)

  // ========================================
  // COLLECTION STATISTICS
  // ========================================

  const withImages = articles.filter(
    article => Boolean(article.image)
  ).length

  const withSourceUrl = articles.filter(
    article => Boolean(article.sourceUrl)
  ).length

  const rawSourceUrlCount =
    uniqueArticles.filter(
      article => Boolean(article.sourceUrl)
    ).length

  console.log(
    '[Google News]',
    {
      query:
        normalizedQuery,

      received:
        items.length,

      recentUnique:
        uniqueArticles.length,

      trusted:
        trustedArticles.length,

      rejected:
        rejectedArticles.length,

      fetched:
        articles.length,

      withImages,

      missingImages:
        articles.length - withImages,

      rawSourceUrlCount,

      withSourceUrl,

      publishers:
        countPublishers(articles),

      rejectedPublishers:
        countPublishers(rejectedArticles),

      cacheEntries:
        RSS_CACHE.size,

      rateLimited:
        Date.now() < blockedUntil,
    }
  )

  return articles
}
