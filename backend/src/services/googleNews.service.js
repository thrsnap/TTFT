
import Parser from 'rss-parser'

const parser = new Parser({
  timeout: 20000,

  customFields: {
    item: [
      'source',
      'media:content',
      'media:thumbnail',
      'media:group',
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
// EXTRACT NEWS SOURCE
// ==========================================

function getSourceObject(item) {
  return Array.isArray(item.source)
    ? item.source[0]
    : item.source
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

  // Fallback to publisher suffix in RSS title.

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
// EXTRACT RSS IMAGE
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

  const type = media?.$?.type || media?.type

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
  // RSS enclosure image.

  if (
    item.enclosure?.url &&
    item.enclosure?.type?.startsWith('image/')
  ) {
    const image = safeUrl(
      item.enclosure.url
    )

    if (image) return image
  }

  // Media RSS thumbnail.

  const thumbnail = extractMediaUrl(
    item['media:thumbnail']
  )

  if (thumbnail) return thumbnail

  // Media RSS content.

  const mediaImage = extractMediaUrl(
    item['media:content']
  )

  if (mediaImage) return mediaImage

  // Media RSS group.

  const groups = Array.isArray(
    item['media:group']
  )
    ? item['media:group']
    : [item['media:group']]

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

  return extractHtmlImage(
    item['content:encoded'] ||
    item.content ||
    item.description ||
    ''
  )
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

  const articles = removeDuplicates(
    normalizedArticles
  )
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

  const publishers = {}

  for (const article of articles) {
    publishers[article.source] =
      (publishers[article.source] || 0) + 1
  }

  console.log('[Google News]', {
    received: items.length,

    fetched: articles.length,

    withImages,

    missingImages:
      articles.length - withImages,

    withSourceUrl,

    publishers,
  })

  return articles
}
