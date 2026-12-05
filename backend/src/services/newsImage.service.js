
import https from 'node:https'
import dns from 'node:dns/promises'
import { isIP } from 'node:net'
import { createRequire } from 'node:module'

import {
  gunzipSync,
  brotliDecompressSync,
  inflateSync,
} from 'node:zlib'

import ipaddr from 'ipaddr.js'
import * as cheerio from 'cheerio'

import {
  isTrustedSource,
} from './newsVerification.service.js'

const require = createRequire(import.meta.url)

const { GoogleDecoder } = require(
  'google-news-url-decoder'
)

const googleDecoder = new GoogleDecoder()

// ==========================================
// CATEGORY FALLBACK IMAGES
// ==========================================

const CATEGORY_IMAGES = {
  gold: '/images/news/gold.svg',
  crypto: '/images/news/crypto.svg',
  forex: '/images/news/forex.svg',
  economy: '/images/news/economy.svg',
  world: '/images/news/world.svg',
  technology: '/images/news/technology.svg',
  geopolitics: '/images/news/geopolitics.svg',
  cybersecurity: '/images/news/cybersecurity.svg',
}

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_REDIRECTS = 4

const MAX_HTML_BYTES = 2 * 1024 * 1024

const MAX_COMPRESSED_BYTES = 2 * 1024 * 1024

const TIMEOUT_MS = 8000

const CACHE_DURATION =
  6 * 60 * 60 * 1000

const FALLBACK_CACHE_DURATION =
  15 * 60 * 1000

const PUBLISHER_BLOCK_DURATION =
  60 * 60 * 1000

const PUBLISHER_RATE_LIMIT_DURATION =
  15 * 60 * 1000

const MAX_CACHE_SIZE = 500

const MAX_IMAGE_CANDIDATES = 20

const imageCache = new Map()

const pendingImages = new Map()

const publisherCooldowns = new Map()

// ==========================================
// FALLBACK IMAGE
// ==========================================

export function getFallbackImage(category) {
  const normalized = String(
    category || 'world'
  ).toLowerCase()

  return Object.hasOwn(
    CATEGORY_IMAGES,
    normalized
  )
    ? CATEGORY_IMAGES[normalized]
    : CATEGORY_IMAGES.world
}

// ==========================================
// VALIDATE EXTERNAL URL
// ==========================================

function safeUrl(value, base) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 4096
  ) {
    return ''
  }

  try {
    const url = base
      ? new URL(value.trim(), base)
      : new URL(value.trim())

    const hostname = url.hostname
      .toLowerCase()
      .replace(/\.$/, '')

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      (url.port && url.port !== '443') ||
      isIP(hostname.replace(/^\[|\]$/g, '')) ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      !hostname.includes('.')
    ) {
      return ''
    }

    url.hash = ''

    return url.href

  } catch {
    return ''
  }
}

function isValidImageUrl(value) {
  return Boolean(safeUrl(value))
}

// ==========================================
// PUBLIC NETWORK ADDRESS VALIDATION
// ==========================================

function isPublicAddress(address) {
  try {
    const parsed = ipaddr.process(address)

    return parsed.range() === 'unicast'

  } catch {
    return false
  }
}

// ==========================================
// SECURE DNS LOOKUP
// ==========================================

async function resolvePublicAddresses(hostname) {
  const addresses = await dns.lookup(
    hostname,
    {
      all: true,
      verbatim: true,
    }
  )

  if (
    !addresses.length ||
    addresses.some(
      entry => !isPublicAddress(entry.address)
    )
  ) {
    throw new Error(
      'Private or invalid network destination'
    )
  }

  return addresses
}

// ==========================================
// GOOGLE NEWS URL CHECK
// ==========================================

function isGoogleNewsUrl(value) {
  try {
    return (
      new URL(value).hostname ===
      'news.google.com'
    )

  } catch {
    return false
  }
}

// ==========================================
// PUBLISHER HOSTNAME
// ==========================================

function getHostname(value) {
  try {
    return new URL(value)
      .hostname
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/\.$/, '')

  } catch {
    return ''
  }
}

// ==========================================
// CHECK PUBLISHER CONSISTENCY
// ==========================================

function matchesPublisher(value, article) {
  if (
    !safeUrl(value) ||
    isGoogleNewsUrl(value)
  ) {
    return false
  }

  if (
    !isTrustedSource(
      article.source,
      value
    )
  ) {
    return false
  }

  if (
    !article.sourceUrl ||
    !safeUrl(article.sourceUrl)
  ) {
    return false
  }

  const expected = getHostname(
    article.sourceUrl
  )

  const actual = getHostname(value)

  if (!expected || !actual) {
    return false
  }

  return (
    actual === expected ||
    actual.endsWith(`.${expected}`)
  )
}

function isAllowedArticleUrl(value, article) {
  return (
    Boolean(safeUrl(value)) &&
    matchesPublisher(value, article)
  )
}

// ==========================================
// PUBLISHER COOLDOWN MANAGEMENT
// ==========================================

function cleanPublisherCooldowns() {
  const now = Date.now()

  for (const [host, entry] of publisherCooldowns) {
    if (entry.expiresAt <= now) {
      publisherCooldowns.delete(host)
    }
  }
}

function getPublisherCooldown(value) {
  cleanPublisherCooldowns()

  const hostname = getHostname(value)

  return (
    publisherCooldowns.get(hostname) ||
    null
  )
}

function getRetryAfterMs(value) {
  if (!value) return 0

  const seconds = Number(value)

  if (
    Number.isFinite(seconds) &&
    seconds >= 0
  ) {
    return seconds * 1000
  }

  const timestamp = Date.parse(value)

  return Number.isFinite(timestamp)
    ? Math.max(0, timestamp - Date.now())
    : 0
}

function setPublisherCooldown(
  value,
  statusCode,
  retryAfter
) {
  const hostname = getHostname(value)

  if (!hostname) return

  if (
    ![401, 403, 429].includes(statusCode)
  ) {
    return
  }

  const defaultDuration =
    statusCode === 429
      ? PUBLISHER_RATE_LIMIT_DURATION
      : PUBLISHER_BLOCK_DURATION

  const duration = Math.max(
    defaultDuration,
    getRetryAfterMs(retryAfter)
  )

  const expiresAt =
    Date.now() + duration

  cleanPublisherCooldowns()

  const previous =
    publisherCooldowns.get(hostname)

  publisherCooldowns.set(hostname, {
    statusCode,

    expiresAt: Math.max(
      expiresAt,
      previous?.expiresAt || 0
    ),
  })

  console.warn(
    '[News Image] Publisher cooldown',
    {
      publisher: hostname,

      statusCode,

      cooldownMinutes:
        Math.ceil(duration / 60000),
    }
  )
}

// ==========================================
// HTML DECOMPRESSION
// ==========================================

function decompressHtml(buffer, encoding) {
  const options = {
    maxOutputLength: MAX_HTML_BYTES,
  }

  let body

  switch (encoding) {
    case 'identity':
      body = buffer
      break

    case 'gzip':
    case 'x-gzip':
      body = gunzipSync(
        buffer,
        options
      )
      break

    case 'br':
      body = brotliDecompressSync(
        buffer,
        options
      )
      break

    case 'deflate':
      body = inflateSync(
        buffer,
        options
      )
      break

    default:
      throw new Error(
        `Unsupported response encoding: ${encoding}`
      )
  }

  if (body.length > MAX_HTML_BYTES) {
    throw new Error(
      'Decompressed HTML response too large'
    )
  }

  return body.toString('utf8')
}

// ==========================================
// SECURE HTML REQUEST
// ==========================================

async function requestHtml(value, article) {
  const normalized = safeUrl(value)

  if (
    !normalized ||
    !isAllowedArticleUrl(normalized, article)
  ) {
    throw new Error(
      'Article destination is not approved'
    )
  }

  // Respect publisher access restrictions.

  const cooldown =
    getPublisherCooldown(normalized)

  if (cooldown) {
    throw new Error(
      `Publisher cooldown active: HTTP ${cooldown.statusCode}`
    )
  }

  const url = new URL(normalized)

  const addresses =
    await resolvePublicAddresses(
      url.hostname
    )

  // Prefer IPv4 when available.

  const selected =
    addresses.find(
      entry => entry.family === 4
    ) || addresses[0]

  return new Promise((resolve, reject) => {
    let timer

    const request = https.request(
      url,
      {
        method: 'GET',

        agent: false,

        family: selected.family,

        // Pin the verified public IP.

        lookup(hostname, options, callback) {
          if (options?.all) {
            callback(null, [selected])

          } else {
            callback(
              null,
              selected.address,
              selected.family
            )
          }
        },

        headers: {
          'User-Agent':
            'CMM-FT-NewsMetadata/1.0',

          Accept:
            'text/html,application/xhtml+xml',

          'Accept-Encoding':
            'gzip, br, deflate',
        },
      },

      response => {
        const statusCode =
          response.statusCode || 0

        const location =
          response.headers.location

        // ==================================
        // HANDLE APPROVED REDIRECTS
        // ==================================

        if (
          [301, 302, 303, 307, 308]
            .includes(statusCode) &&
          location
        ) {
          const redirect = safeUrl(
            location,
            normalized
          )

          response.destroy()

          if (
            !redirect ||
            !isAllowedArticleUrl(
              redirect,
              article
            )
          ) {
            reject(
              new Error(
                'Redirect destination is not approved'
              )
            )

            return
          }

          resolve({
            redirect,
          })

          return
        }

        // ==================================
        // CHECK HTTP STATUS
        // ==================================

        if (statusCode !== 200) {
          setPublisherCooldown(
            normalized,

            statusCode,

            response.headers['retry-after']
          )

          response.destroy()

          reject(
            new Error(`HTTP ${statusCode}`)
          )

          return
        }

        // ==================================
        // CHECK CONTENT TYPE
        // ==================================

        const contentType = String(
          response.headers['content-type'] || ''
        ).toLowerCase()

        if (
          !contentType.includes('text/html') &&
          !contentType.includes(
            'application/xhtml+xml'
          )
        ) {
          response.destroy()

          reject(
            new Error('Response is not HTML')
          )

          return
        }

        // ==================================
        // CHECK COMPRESSION FORMAT
        // ==================================

        const contentEncoding = String(
          response.headers[
            'content-encoding'
          ] || 'identity'
        )
          .trim()
          .toLowerCase()

        const supportedEncodings = [
          'identity',
          'gzip',
          'x-gzip',
          'br',
          'deflate',
        ]

        if (
          !supportedEncodings.includes(
            contentEncoding
          )
        ) {
          response.destroy()

          reject(
            new Error(
              `Unsupported response encoding: ${contentEncoding}`
            )
          )

          return
        }

        // ==================================
        // CHECK RESPONSE SIZE
        // ==================================

        const contentLength = Number(
          response.headers['content-length']
        )

        if (
          Number.isFinite(contentLength) &&
          contentLength > MAX_COMPRESSED_BYTES
        ) {
          response.destroy()

          reject(
            new Error(
              'Compressed HTML response too large'
            )
          )

          return
        }

        const chunks = []

        let size = 0

        response.on('data', chunk => {
          size += chunk.length

          if (size > MAX_COMPRESSED_BYTES) {
            response.destroy(
              new Error(
                'Compressed HTML response too large'
              )
            )

            return
          }

          chunks.push(chunk)
        })

        response.on('error', reject)

        response.on('aborted', () => {
          reject(
            new Error('Response aborted')
          )
        })

        // ==================================
        // DECOMPRESS HTML
        // ==================================

        response.on('end', () => {
          try {
            const buffer = Buffer.concat(
              chunks
            )

            const html = decompressHtml(
              buffer,
              contentEncoding
            )

            resolve({
              url: normalized,
              html,
            })

          } catch (error) {
            reject(error)
          }
        })
      }
    )

    // ======================================
    // REQUEST TIMEOUT
    // ======================================

    timer = setTimeout(() => {
      request.destroy(
        new Error(
          'Image metadata request timeout'
        )
      )
    }, TIMEOUT_MS)

    request.on('error', reject)

    request.on('close', () => {
      clearTimeout(timer)
    })

    request.end()
  })
}

// ==========================================
// FOLLOW APPROVED REDIRECTS
// ==========================================

async function fetchArticlePage(value, article) {
  let current = safeUrl(value)

  const visited = new Set()

  for (
    let index = 0;
    index <= MAX_REDIRECTS;
    index++
  ) {
    if (
      !current ||
      visited.has(current) ||
      !isAllowedArticleUrl(
        current,
        article
      )
    ) {
      throw new Error(
        'Invalid or repeated redirect'
      )
    }

    visited.add(current)

    const result = await requestHtml(
      current,
      article
    )

    if (result.redirect) {
      current = result.redirect

      continue
    }

    return result
  }

  throw new Error(
    'Maximum redirect limit reached'
  )
}

// ==========================================
// FILTER UNSUITABLE IMAGE URLS
// ==========================================

function isSuitableImage(value) {
  const normalized = safeUrl(value)

  if (!normalized) {
    return false
  }

  const url = new URL(normalized)

  const pathname =
    url.pathname.toLowerCase()

  // Avoid common publisher logos,
  // placeholder images and tracking pixels.

  const blockedPatterns = [
    /(?:^|[/_.-])favicon(?:[/_.-]|$)/i,

    /(?:^|[/_.-])logo(?:[/_.-]|$)/i,

    /(?:^|[/_.-])sprite(?:[/_.-]|$)/i,

    /(?:^|[/_.-])placeholder(?:[/_.-]|$)/i,

    /(?:^|[/_.-])tracking-pixel(?:[/_.-]|$)/i,

    /(?:^|[/_.-])default-image(?:[/_.-]|$)/i,

    /\.ico$/i,

    /\.svg$/i,
  ]

  return !blockedPatterns.some(
    pattern => pattern.test(pathname)
  )
}

// ==========================================
// EXTRACT JSON-LD ARTICLE IMAGES
// ==========================================

function extractStructuredImages($) {
  const images = []

  let visitedNodes = 0

  const MAX_NODES = 1000

  const ARTICLE_TYPES = new Set([
    'NewsArticle',

    'Article',

    'ReportageNewsArticle',

    'AnalysisNewsArticle',

    'OpinionNewsArticle',

    'BlogPosting',

    'VideoObject',

    'LiveBlogPosting',
  ])

  function collectImage(value, depth = 0) {
    if (
      depth > 8 ||
      images.length >= MAX_IMAGE_CANDIDATES
    ) {
      return
    }

    if (typeof value === 'string') {
      images.push(value)

      return
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        collectImage(item, depth + 1)

        if (
          images.length >= MAX_IMAGE_CANDIDATES
        ) {
          break
        }
      }

      return
    }

    if (
      !value ||
      typeof value !== 'object'
    ) {
      return
    }

    collectImage(
      value.contentUrl ||
      value.url ||
      '',
      depth + 1
    )
  }

  function visit(node, depth = 0) {
    if (
      !node ||
      depth > 12 ||
      visitedNodes >= MAX_NODES ||
      images.length >= MAX_IMAGE_CANDIDATES
    ) {
      return
    }

    visitedNodes++

    if (Array.isArray(node)) {
      for (const item of node) {
        visit(item, depth + 1)

        if (visitedNodes >= MAX_NODES) {
          break
        }
      }

      return
    }

    if (typeof node !== 'object') {
      return
    }

    const rawTypes = Array.isArray(
      node['@type']
    )
      ? node['@type']
      : [node['@type']]

    const types = rawTypes.map(type =>
      String(type || '')
        .split(/[\/#]/)
        .pop()
    )

    const isArticle = types.some(
      type => ARTICLE_TYPES.has(type)
    )

    if (isArticle) {
      collectImage(node.image)

      collectImage(node.thumbnailUrl)
    }

    for (const key of [
      '@graph',

      'mainEntity',

      'mainEntityOfPage',

      'subjectOf',
    ]) {
      if (node[key]) {
        visit(
          node[key],
          depth + 1
        )
      }
    }
  }

  $(
    'script[type="application/ld+json"]'
  ).each((index, element) => {
    if (
      index >= 30 ||
      visitedNodes >= MAX_NODES
    ) {
      return false
    }

    try {
      const content = $(element).text()

      if (
        !content ||
        content.length > 250000
      ) {
        return
      }

      const data = JSON.parse(content)

      visit(data)

    } catch {
      // Ignore invalid structured metadata.
    }
  })

  return images
}

// ==========================================
// EXTRACT ORIGINAL PUBLISHER IMAGES
// ==========================================

function extractPublisherImages(
  html,
  pageUrl
) {
  const $ = cheerio.load(html)

  const candidates = []

  // ========================================
  // PRIORITY 1: OPEN GRAPH METADATA
  // ========================================

  const metaSelectors = [
    'meta[property="og:image:secure_url"]',

    'meta[property="og:image"]',

    'meta[property="og:image:url"]',

    'meta[name="og:image"]',

    'meta[name="twitter:image"]',

    'meta[property="twitter:image"]',

    'meta[name="twitter:image:src"]',

    'meta[itemprop="image"]',

    'meta[name="thumbnail"]',
  ]

  for (const selector of metaSelectors) {
    $(selector).each((index, element) => {
      const value = $(element).attr(
        'content'
      )

      if (value) {
        candidates.push(value)
      }
    })
  }

  // ========================================
  // PRIORITY 2: JSON-LD STRUCTURED DATA
  // ========================================

  candidates.push(
    ...extractStructuredImages($)
  )

  // ========================================
  // PRIORITY 3: ARTICLE IMAGE LINKS
  // ========================================

  $('link[rel="image_src"]').each(
    (index, element) => {
      const value = $(element).attr(
        'href'
      )

      if (value) {
        candidates.push(value)
      }
    }
  )

  // ========================================
  // NORMALIZE AND VALIDATE CANDIDATES
  // ========================================

  const unique = new Set()

  for (const candidate of candidates) {
    const image = safeUrl(
      candidate,
      pageUrl
    )

    if (
      !image ||
      !isSuitableImage(image)
    ) {
      continue
    }

    unique.add(image)

    if (
      unique.size >= MAX_IMAGE_CANDIDATES
    ) {
      break
    }
  }

  return [...unique]
}

// ==========================================
// SELECT VALID PUBLIC IMAGE
// ==========================================

async function selectPublisherImage(images) {
  for (const image of images) {
    try {
      await resolvePublicAddresses(
        new URL(image).hostname
      )

      return image

    } catch {
      // Try the next image candidate.
    }
  }

  return ''
}

// ==========================================
// IMAGE CACHE
// ==========================================

function getCachedImage(key) {
  const cached = imageCache.get(key)

  if (!cached) {
    return null
  }

  if (
    cached.expiresAt <= Date.now()
  ) {
    imageCache.delete(key)

    return null
  }

  return cached.data
}

function cacheImage(key, data) {
  const now = Date.now()

  for (const [cacheKey, entry] of imageCache) {
    if (entry.expiresAt <= now) {
      imageCache.delete(cacheKey)
    }
  }

  if (
    !imageCache.has(key) &&
    imageCache.size >= MAX_CACHE_SIZE
  ) {
    const oldestKey =
      imageCache.keys().next().value

    imageCache.delete(oldestKey)
  }

  imageCache.set(key, {
    data,

    expiresAt:
      Date.now() +
      (
        data.imageSource === 'fallback'

          ? FALLBACK_CACHE_DURATION

          : CACHE_DURATION
      ),
  })
}

// ==========================================
// DEFAULT FALLBACK RESULT
// ==========================================

function fallbackResult(article) {
  const originalUrl = safeUrl(
    article.originalUrl
  )

  return {
    image: getFallbackImage(
      article.category
    ),

    imageSource: 'fallback',

    originalUrl:
      originalUrl &&
      matchesPublisher(
        originalUrl,
        article
      )
        ? originalUrl
        : '',
  }
}

// ==========================================
// GOOGLE NEWS URL DECODER
// ==========================================

async function resolveOriginalArticleUrl(
  article
) {
  // Reuse an existing validated
  // publisher URL.

  const existing = safeUrl(
    article.originalUrl
  )

  if (
    existing &&
    matchesPublisher(existing, article)
  ) {
    return existing
  }

  const link = safeUrl(article.link)

  if (!link) {
    return ''
  }

  // Direct publisher article URL.

  if (!isGoogleNewsUrl(link)) {
    return matchesPublisher(
      link,
      article
    )
      ? link
      : ''
  }

  // Validate the Google News article path.

  const pathname =
    new URL(link).pathname

  if (
    !/^\/(?:rss\/)?articles\/[A-Za-z0-9_-]+\/?$/
      .test(pathname)
  ) {
    return ''
  }

  try {
    const result =
      await googleDecoder.decode(link)

    const decoded = result?.status
      ? safeUrl(result.decoded_url)
      : ''

    if (
      !decoded ||
      !matchesPublisher(
        decoded,
        article
      )
    ) {
      return ''
    }

    console.log(
      '[News Image] URL decoded',
      {
        source: article.source,

        originalUrl: decoded,
      }
    )

    return decoded

  } catch (error) {
    console.warn(
      '[News Image] Decode failed',
      {
        source: article.source,

        reason: error.message,
      }
    )

    return ''
  }
}

// ==========================================
// RESOLVE PUBLISHER IMAGE
// ==========================================

async function fetchPublisherImage(
  article,
  cacheKey
) {
  let originalUrl = ''

  try {
    // ======================================
    // DECODE ORIGINAL PUBLISHER URL
    // ======================================

    originalUrl =
      await resolveOriginalArticleUrl(
        article
      )

    if (!originalUrl) {
      throw new Error(
        'Unable to resolve original publisher URL'
      )
    }

    // ======================================
    // RESPECT PUBLISHER COOLDOWN
    // ======================================

    const cooldown =
      getPublisherCooldown(originalUrl)

    if (cooldown) {
      throw new Error(
        `Publisher cooldown active: HTTP ${cooldown.statusCode}`
      )
    }

    // ======================================
    // FETCH PUBLISHER ARTICLE
    // ======================================

    const page = await fetchArticlePage(
      originalUrl,
      article
    )

    if (
      !matchesPublisher(
        page.url,
        article
      )
    ) {
      throw new Error(
        'Original publisher URL could not be confirmed'
      )
    }

    const publisherUrl =
      new URL(page.url)

    // Do not use publisher homepage images.

    if (publisherUrl.pathname === '/') {
      throw new Error(
        'Publisher homepage is not an article'
      )
    }

    originalUrl = page.url

    // ======================================
    // EXTRACT ALL VALID IMAGE CANDIDATES
    // ======================================

    const candidates =
      extractPublisherImages(
        page.html,
        page.url
      )

    console.log(
      '[News Image] Image candidates',
      {
        source: article.source,

        candidates: candidates.length,
      }
    )

    if (!candidates.length) {
      throw new Error(
        'Publisher image not available'
      )
    }

    // ======================================
    // SELECT A PUBLIC IMAGE URL
    // ======================================

    const image =
      await selectPublisherImage(
        candidates
      )

    if (!image) {
      throw new Error(
        'No valid public image URL found'
      )
    }

    const result = {
      image,

      originalUrl,

      imageSource: 'publisher',
    }

    cacheImage(cacheKey, result)

    console.log(
      '[News Image] Publisher image found',
      {
        source: article.source,

        category: article.category,

        image,
      }
    )

    return result

  } catch (error) {
    // Preserve a successfully decoded
    // original publisher URL.

    const result = fallbackResult({
      ...article,

      originalUrl:
        originalUrl ||
        article.originalUrl,
    })

    cacheImage(cacheKey, result)

    console.log(
      '[News Image] Using fallback',
      {
        source: article.source,

        category: article.category,

        originalUrl:
          result.originalUrl,

        reason: error.message,
      }
    )

    return result
  }
}

// ==========================================
// RESOLVE ORIGINAL NEWS IMAGE
// ==========================================

async function resolveImageData(article) {
  // ========================================
  // PRIORITY 1: EXISTING RSS IMAGE
  // ========================================

  if (
    isValidImageUrl(article.image) &&
    isSuitableImage(article.image)
  ) {
    const image = safeUrl(article.image)

    try {
      await resolvePublicAddresses(
        new URL(image).hostname
      )

      const originalUrl = safeUrl(
        article.originalUrl
      )

      return {
        image,

        imageSource:
          article.imageSource === 'publisher'

            ? 'publisher'

            : 'rss',

        originalUrl:
          originalUrl &&
          matchesPublisher(
            originalUrl,
            article
          )
            ? originalUrl
            : '',
      }

    } catch {
      // Continue to publisher retrieval.
    }
  }

  // ========================================
  // CHECK CONFIGURATION
  // ========================================

  if (
    process.env.NEWS_IMAGE_FETCH_ENABLED !== 'true'
  ) {
    return fallbackResult(article)
  }

  const articleUrl =
    safeUrl(article.link) ||
    safeUrl(article.originalUrl)

  if (!articleUrl) {
    return fallbackResult(article)
  }

  // ========================================
  // PRIORITY 2: CACHED IMAGE
  // ========================================

  const cacheKey = JSON.stringify([
    articleUrl,

    article.source || '',

    article.sourceUrl || '',

    article.originalUrl || '',
  ])

  const cached = getCachedImage(cacheKey)

  if (cached) {
    console.log(
      '[News Image] Cache HIT',
      {
        source: article.source,

        imageSource: cached.imageSource,
      }
    )

    return cached.imageSource === 'fallback'
      ? {
          ...cached,

          image: getFallbackImage(
            article.category
          ),
        }
      : cached
  }

  // ========================================
  // PREVENT DUPLICATE IMAGE REQUESTS
  // ========================================

  if (pendingImages.has(cacheKey)) {
    const result =
      await pendingImages.get(cacheKey)

    return result.imageSource === 'fallback'
      ? {
          ...result,

          image: getFallbackImage(
            article.category
          ),
        }
      : result
  }

  // ========================================
  // PRIORITY 3: ORIGINAL PUBLISHER IMAGE
  // ========================================

  const task = fetchPublisherImage(
    article,
    cacheKey
  )

  pendingImages.set(
    cacheKey,
    task
  )

  try {
    return await task

  } finally {
    pendingImages.delete(cacheKey)
  }
}

// ==========================================
// IMAGE SERVICE STATUS
// ==========================================

export function getNewsImageStatus() {
  cleanPublisherCooldowns()

  return {
    enabled:
      process.env.NEWS_IMAGE_FETCH_ENABLED === 'true',

    cacheEntries:
      imageCache.size,

    pendingRequests:
      pendingImages.size,

    publisherCooldowns:
      Array.from(
        publisherCooldowns.entries()
      ).map(([publisher, entry]) => ({
        publisher,

        statusCode:
          entry.statusCode,

        resumeAt:
          new Date(
            entry.expiresAt
          ).toISOString(),

        remainingSeconds:
          Math.max(
            0,

            Math.ceil(
              (
                entry.expiresAt -
                Date.now()
              ) / 1000
            )
          ),
      })),
  }
}

// ==========================================
// RESOLVE NEWS IMAGE
// ==========================================

export async function resolveNewsImage(article) {
  const result = await resolveImageData(
    article
  )

  return result.image
}

// ==========================================
// ENRICH NEWS ARTICLE
// ==========================================

export async function enrichNewsImage(article) {
  const result = await resolveImageData(
    article
  )

  return {
    ...article,

    image: result.image,

    imageSource: result.imageSource,

    originalUrl: result.originalUrl,
  }
}
