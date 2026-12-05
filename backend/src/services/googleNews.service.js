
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
    const url = new URL(value.trim())

    if (
      !['https:', 'http:'].includes(url.protocol) ||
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
    item.rawSource || item.source

  return Array.isArray(source)
    ? source[0]
    : source
}

function extractSource(item) {
  const source = getSourceObject(item)

  const value =
    typeof source === 'string'
      ? source
      : source?._ || source?.name || ''

  const normalized = String(value)
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .trim()

  if (normalized) {
    return normalized
  }

  // Compatibility fallback for missing RSS
  // publisher metadata.

  const title = String(item.title || '')

  const separator = title.lastIndexOf(' - ')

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
  if (!media) return ''

  if (Array.isArray(media)) {
    for (const entry of media) {
      const image = extractMediaUrl(entry)

      if (image) return image
    }

    return ''
  }

  const type =
    media?.$?.type || media?.type

  const medium =
    media?.$?.medium || media?.medium

  if (
    type &&
    !String(type).startsWith('image/')
  ) {
    return ''
  }

  if (medium && medium !== 'image') {
    return ''
  }

  return safeUrl(
    media?.$?.url ||
    media?.url ||
    ''
  )
}

function extractHtmlImage(html) {
  if (typeof html !== 'string') {
    return ''
  }

  const match = html.match(
    /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i
  )

  return safeUrl(
    match?.[1]?.replace(/&amp;/g, '&') || ''
  )
}

function extractImage(item) {
  // RSS enclosure.

  if (
    item.enclosure?.url &&
    item.enclosure?.type?.startsWith('image/')
  ) {
    const image = safeUrl(
      item.enclosure.url
    )

    if (image) return image
  }

  // RSS thumbnail.

  const thumbnail = extractMediaUrl(
    item.mediaThumbnail ||
    item['media:thumbnail']
  )

  if (thumbnail) return thumbnail

  // RSS media content.

  const mediaImage = extractMediaUrl(
    item.mediaContent ||
    item['media:content']
  )

  if (mediaImage) return mediaImage

  // RSS media groups.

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

    if (image) return image
  }

  // HTML image.

  const htmlFields = [
    item['content:encoded'],
    item.content,
    item.description,
  ]

  for (const html of htmlFields) {
    const image = extractHtmlImage(html)

    if (image) return image
  }

  return ''
}

// ==========================================
// NORMALIZE PUBLICATION DATE
// ==========================================

function normalizeDate(value) {
  if (!value) return null

  const timestamp = Date.parse(value)

  if (!Number.isFinite(timestamp)) {
    return null
  }

  return new Date(timestamp).toISOString()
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

  const age = Date.now() - timestamp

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

  return Object.fromEntries(publishers)
}

// ==========================================
// GOOGLE NEWS RSS
// ==========================================

export async function fetchGoogleNews({
  query = 'bitcoin OR gold OR cryptocurrency',
  limit = 30,
} = {}) {

  const requestedLimit = Number(limit)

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

  const url = new URL(
    'https://news.google.com/rss/search'
  )

  url.searchParams.set(
    'q',
    `${query} when:1d`
  )

  url.searchParams.set('hl', 'en-US')
  url.searchParams.set('gl', 'US')
  url.searchParams.set('ceid', 'US:en')

  const feed = await parser.parseURL(
    url.href
  )

  const items = feed.items || []

  // Normalize all available RSS articles
  // before applying the collection limit.

  const normalizedArticles = items
    .filter(item =>
      item.title &&
      safeUrl(item.link)
    )
    .map(item => ({
      title: String(item.title).trim(),

      link: safeUrl(item.link),

      source: extractSource(item),

      sourceUrl: extractSourceUrl(item),

      publishedAt: normalizeDate(
        item.isoDate || item.pubDate
      ),

      image: extractImage(item),
    }))
    .filter(article =>
      article.publishedAt &&
      isRecentArticle(article)
    )

  const uniqueArticles = removeDuplicates(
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

  // IMPORTANT:
  // Apply the collection limit only AFTER
  // checking publisher quality.

  const articles = trustedArticles
    .sort((a, b) =>
      Date.parse(b.publishedAt) -
      Date.parse(a.publishedAt)
    )
    .slice(0, safeLimit)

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

  console.log('[Google News]', {
    received: items.length,

    recentUnique: uniqueArticles.length,

    trusted: trustedArticles.length,

    rejected: rejectedArticles.length,

    fetched: articles.length,

    withImages,

    missingImages:
      articles.length - withImages,

    rawSourceUrlCount,

    withSourceUrl,

    publishers: countPublishers(articles),

    rejectedPublishers:
      countPublishers(rejectedArticles),
  })

  return articles
}
