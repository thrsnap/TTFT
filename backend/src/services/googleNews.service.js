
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
  if (typeof value !== 'string' || !value.trim()) {
    return ''
  }

  try {
    const url = new URL(value.trim())

    if (!['https:', 'http:'].includes(url.protocol)) {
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

function extractSource(item) {
  if (typeof item.source === 'string') {
    return item.source.trim() || 'Google News'
  }

  return (
    item.source?._ ||
    item.source?.name ||
    'Google News'
  )
}

function extractSourceUrl(item) {
  return safeUrl(
    item.source?.$?.url ||
    item.source?.url ||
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
    const image = safeUrl(item.enclosure.url)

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

  // Image within article HTML.
  const htmlImage = extractHtmlImage(
    item['content:encoded'] ||
    item.content ||
    item.description ||
    ''
  )

  return htmlImage || ''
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
// GOOGLE NEWS RSS
// ==========================================

export async function fetchGoogleNews({
  query = 'bitcoin OR gold OR cryptocurrency',
  limit = 30,
} = {}) {

  const requestedLimit = Number(limit)

  const safeLimit = Number.isFinite(requestedLimit)
    ? Math.max(1, Math.min(100, Math.floor(requestedLimit)))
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

  const feed = await parser.parseURL(url.href)

  const articles = (feed.items || [])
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

    .filter(article => article.publishedAt)

    .sort((a, b) =>
      Date.parse(b.publishedAt) -
      Date.parse(a.publishedAt)
    )

    .slice(0, safeLimit)

  const withImages = articles.filter(
    article => Boolean(article.image)
  ).length

  console.log('[Google News]', {
    fetched: articles.length,
    withImages,
    missingImages: articles.length - withImages,
  })

  return articles
}
