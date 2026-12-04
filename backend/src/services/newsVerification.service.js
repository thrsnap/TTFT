
import NewsArticle from '../models/newsArticle.model.js'

import {
  qualifiesForBreakingNews,
} from './newsTranslation.service.js'

// ==========================================
// APPROVED NEWS SOURCES
// ==========================================

const TRUSTED_SOURCES = new Set([
  'reuters',
  'bloomberg',
  'associated press',
  'ap news',
  'bbc',
  'bbc news',
  'bbc business',
  'the guardian',
  'al jazeera',
  'cnn',
  'cnn business',

  'cnbc',
  'cnbc international',
  'financial times',
  'the wall street journal',
  'wall street journal',
  'marketwatch',
  'investing.com',
  'investing',
  'yahoo finance',
  'business insider',
  'fortune',
  'forbes',
  'barrons',
  'the economic times',
  'business standard',

  'kitco',
  'kitco news',
  'fxstreet',
  'fxempire',
  'dailyfx',
  'forexlive',
  'investinglive',

  'coindesk',
  'cointelegraph',
  'the block',
  'decrypt',
  'cryptoslate',
  'blockworks',
  'bitcoin magazine',
  'bitcoin.com news',
  'dl news',

  'the hacker news',
  'bleepingcomputer',
  'techcrunch',
  'wired',
  'ars technica',
  'the verge',

  'federal reserve',
  'european central bank',
  'bank of england',
  'bank of japan',
  'bank of canada',
  'reserve bank of australia',
  'reserve bank of new zealand',
  'swiss national bank',
  'international monetary fund',
  'world bank',
  'u.s. bureau of labor statistics',
  'bureau of economic analysis',

  'nikkei asia',
  'south china morning post',
  'the japan times',
  'dw',
  'france 24',
  'oilprice.com',
])

const SOURCE_ALIASES = new Map([
  ['reuters.com', 'reuters'],
  ['bloomberg.com', 'bloomberg'],
  ['cnbc.com', 'cnbc'],
  ['finance.yahoo.com', 'yahoo finance'],
  ['kitco.com', 'kitco'],
  ['coindesk.com', 'coindesk'],
  ['cointelegraph.com', 'cointelegraph'],
  ['fxstreet.com', 'fxstreet'],
  ['fxempire.com', 'fxempire'],
  ['theblock.co', 'the block'],
  ['decrypt.co', 'decrypt'],
  ['apnews.com', 'ap news'],
  ['bbc.com', 'bbc'],
  ['bbc.co.uk', 'bbc'],
  ['wsj.com', 'wall street journal'],
  ['ft.com', 'financial times'],
  ['marketwatch.com', 'marketwatch'],
  ['thehackernews.com', 'the hacker news'],
  ['cryptoslate.com', 'cryptoslate'],
  ['blockworks.co', 'blockworks'],
  ['federalreserve.gov', 'federal reserve'],
  ['ecb.europa.eu', 'european central bank'],
  ['bankofengland.co.uk', 'bank of england'],
  ['boj.or.jp', 'bank of japan'],
  ['bls.gov', 'u.s. bureau of labor statistics'],
  ['bea.gov', 'bureau of economic analysis'],
  ['bleepingcomputer.com', 'bleepingcomputer'],
  ['techcrunch.com', 'techcrunch'],
  ['barrons.com', 'barrons'],
  ['theguardian.com', 'the guardian'],
  ['aljazeera.com', 'al jazeera'],
  ['cnn.com', 'cnn'],
])

// ==========================================
// IRRELEVANT NEWS FILTER
// ==========================================

const BLOCKED_PATTERNS = [
  /\bgold-guide\b/i,
  /\bcultural journey\b/i,
  /\btravel guide\b/i,
  /\btour package\b/i,
  /\bjewelry sale\b/i,
  /\bjewellery sale\b/i,
  /\bhoroscope\b/i,
  /\bcoupon code\b/i,
  /\bshopping deals\b/i,
  /\bsponsored content\b/i,
  /\badvertorial\b/i,
  /\bcelebrity gossip\b/i,
  /\bpress release distribution\b/i,
]

// ==========================================
// GLOBAL MARKET RELEVANCE
// ==========================================

const MARKET_PATTERNS = [
  // Gold
  /\bgold\b/i,
  /\bxauusd\b/i,
  /\bbullion\b/i,
  /\bprecious metals?\b/i,
  /\bsilver\b/i,

  // Forex
  /\bforex\b/i,
  /\bforeign exchange\b/i,
  /\bcurrenc(?:y|ies)\b/i,
  /\bus dollar\b/i,
  /\bdollar\b/i,
  /\bdxy\b/i,
  /\beuro\b/i,
  /\byen\b/i,
  /\bsterling\b/i,
  /\byuan\b/i,
  /\bswiss franc\b/i,
  /\beurusd\b/i,
  /\bgbpusd\b/i,
  /\busdjpy\b/i,

  // Crypto
  /\bbitcoin\b/i,
  /\bbtc\b/i,
  /\bethereum\b/i,
  /\beth\b/i,
  /\bcrypto(?:currency|currencies)?\b/i,
  /\bdigital assets?\b/i,
  /\bsolana\b/i,
  /\bxrp\b/i,
  /\bbnb\b/i,
  /\bstablecoins?\b/i,
  /\bblockchain\b/i,

  // Central banks
  /\bfederal reserve\b/i,
  /\bfed\b/i,
  /\bfomc\b/i,
  /\becb\b/i,
  /\bboj\b/i,
  /\bboe\b/i,
  /\bcentral banks?\b/i,
  /\bbank of japan\b/i,
  /\bbank of england\b/i,
  /\beuropean central bank\b/i,
  /\bmonetary policy\b/i,
  /\binterest rates?\b/i,
  /\brate cuts?\b/i,
  /\brate hikes?\b/i,

  // Economic indicators
  /\binflation\b/i,
  /\bcpi\b/i,
  /\bppi\b/i,
  /\bpce\b/i,
  /\bgdp\b/i,
  /\bnfp\b/i,
  /\bnonfarm payrolls?\b/i,
  /\bunemployment\b/i,
  /\bjobs report\b/i,
  /\brecession\b/i,
  /\btreasury yields?\b/i,
  /\bbond yields?\b/i,
  /\bfinancial cris[ie]s\b/i,
  /\bbanking crisis\b/i,
  /\bsovereign debt\b/i,

  // World and geopolitics
  /\bsanctions?\b/i,
  /\bgeopolitic\w*\b/i,
  /\btrade wars?\b/i,
  /\btariffs?\b/i,
  /\bmilitary conflicts?\b/i,
  /\bmilitary escalation\b/i,
  /\binternational conflicts?\b/i,
  /\bceasefire\b/i,
  /\bpeace talks\b/i,
  /\binvasion\b/i,
  /\bwar\b/i,
  /\beconomic policy\b/i,
  /\bgovernment shutdown\b/i,
  /\btrade restrictions?\b/i,
  /\bexport restrictions?\b/i,
  /\bglobal markets?\b/i,

  // Energy
  /\bcrude oil\b/i,
  /\boil prices?\b/i,
  /\bopec\b/i,
  /\bbrent\b/i,
  /\bwti\b/i,
  /\benergy crisis\b/i,
  /\boil supply\b/i,
  /\bshipping disruption\b/i,
]

const HIGH_PRIORITY_PATTERNS = [
  /\brate cuts?\b/i,
  /\brate hikes?\b/i,
  /\brate decisions?\b/i,
  /\bemergency\b/i,
  /\bunexpected\b/i,
  /\bsurprise\b/i,
  /\bcrash(?:es|ed)?\b/i,
  /\bplung(?:e|es|ed)\b/i,
  /\bsurg(?:e|es|ed)\b/i,
  /\bliquidations?\b/i,
  /\bhack(?:ed|ing)?\b/i,
  /\bexploit(?:ed)?\b/i,
  /\bsecurity breach\b/i,
  /\bbankruptcy\b/i,
  /\binsolvency\b/i,
  /\bregulatory approval\b/i,
  /\betf approval\b/i,
  /\bsanctions?\b/i,
  /\btariffs?\b/i,
  /\bmilitary escalation\b/i,
  /\bceasefire\b/i,
  /\bsupply disruption\b/i,
  /\brecord high\b/i,
  /\brecord low\b/i,
  /\ball-time high\b/i,
  /\ball-time low\b/i,
]

// ==========================================
// SOURCE NORMALIZATION
// ==========================================

function normalizeSource(source) {
  const normalized = String(source || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/$/, '')
    .replace(/\s+/g, ' ')

  return SOURCE_ALIASES.get(normalized) ||
    normalized
}

export function isTrustedSource(source) {
  return TRUSTED_SOURCES.has(
    normalizeSource(source)
  )
}

// ==========================================
// BASIC VALIDATION
// ==========================================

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

  return age >= 0 &&
    age <= 24 * 60 * 60 * 1000
}

function isRelevant(article) {
  const title = String(article?.title || '')

  return !BLOCKED_PATTERNS.some(
    pattern => pattern.test(title)
  )
}

function isValidLink(link) {
  try {
    const url = new URL(link)

    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    )

  } catch {
    return false
  }
}

function hasBasicContent(article) {
  if (!article) return false

  return [
    article.title,
    article.source,
    article.link,
  ].every(value =>
    typeof value === 'string' &&
    value.trim().length > 0
  ) && isValidLink(article.link)
}

function hasValidContent(article) {
  return hasBasicContent(article) &&
    [
      article.titleKm,
      article.summaryEn,
      article.summaryKm,
    ].every(value =>
      typeof value === 'string' &&
      value.trim().length > 0
    )
}

// ==========================================
// PRIORITY SCORING
// ==========================================

export function isMarketRelevant(article) {
  const title = String(article?.title || '')

  return MARKET_PATTERNS.some(
    pattern => pattern.test(title)
  )
}

export function getBreakingPriority(article) {
  const title = String(article?.title || '')

  let score = 0

  if (isTrustedSource(article?.source)) {
    score += 20
  }

  if (isMarketRelevant(article)) {
    score += 30
  }

  for (const pattern of HIGH_PRIORITY_PATTERNS) {
    if (pattern.test(title)) {
      score += 10
    }
  }

  const timestamp = new Date(
    article?.publishedAt
  ).getTime()

  if (Number.isFinite(timestamp)) {
    const age = Date.now() - timestamp

    if (age >= 0 && age <= 3600000) {
      score += 20

    } else if (
      age >= 0 &&
      age <= 3 * 3600000
    ) {
      score += 10
    }
  }

  return Math.min(score, 100)
}

// ==========================================
// PRE-AI SCREENING
// ==========================================

export function screenBeforeAI(
  article,
  { breakingOnly = false } = {}
) {
  const reasons = []

  const trustedSource = isTrustedSource(
    article?.source
  )

  if (!hasBasicContent(article)) {
    reasons.push('Missing or invalid RSS content')
  }

  if (!isRecent(article)) {
    reasons.push('Outdated or invalid publication date')
  }

  if (!isRelevant(article)) {
    reasons.push('Irrelevant or promotional article')
  }

  if (!trustedSource) {
    reasons.push('Publisher not in approved source list')
  }

  if (
    breakingOnly &&
    !isMarketRelevant(article)
  ) {
    reasons.push('No relevant financial market headline')
  }

  return {
    eligible: reasons.length === 0,
    trustedSource,
    priority: getBreakingPriority(article),
    reasons,
  }
}

// ==========================================
// FILTER RSS CANDIDATES
// ==========================================

export function filterNewsCandidates(
  articles,
  { breakingOnly = false } = {}
) {
  if (!Array.isArray(articles)) {
    return []
  }

  const accepted = []
  const rejected = new Map()

  for (const article of articles) {
    const screening = screenBeforeAI(
      article,
      { breakingOnly }
    )

    if (!screening.eligible) {
      for (const reason of screening.reasons) {
        rejected.set(
          reason,
          (rejected.get(reason) || 0) + 1
        )
      }

      continue
    }

    accepted.push({
      article,
      priority: screening.priority,
    })
  }

  accepted.sort((a, b) => {
    if (
      breakingOnly &&
      b.priority !== a.priority
    ) {
      return b.priority - a.priority
    }

    return (
      new Date(b.article.publishedAt) -
      new Date(a.article.publishedAt)
    )
  })

  console.log('[Pre-AI Screening]', {
    mode: breakingOnly ? 'breaking' : 'latest',
    received: articles.length,
    accepted: accepted.length,
    rejected: articles.length - accepted.length,
    rejectionReasons: Object.fromEntries(rejected),
  })

  return accepted.map(item => item.article)
}

// ==========================================
// POST-AI SCREENING
// ==========================================

export function screenNewsArticle(article) {
  const screening = screenBeforeAI(article)

  const reasons = [...screening.reasons]

  if (!hasValidContent(article)) {
    reasons.push('Incomplete translated content')
  }

  const eligible = reasons.length === 0

  return {
    eligible,

    trustedSource: screening.trustedSource,

    breakingCandidate:
      eligible &&
      qualifiesForBreakingNews(article),

    reasons,
  }
}

async function getPendingArticles() {
  const now = new Date()

  const cutoff = new Date(
    Date.now() - 24 * 60 * 60 * 1000
  )

  return NewsArticle.find({
    status: 'draft',
    verified: false,

    publishedAt: {
      $gte: cutoff,
      $lte: now,
    },
  })
    .sort({
      publishedAt: -1,
      _id: -1,
    })
    .limit(500)
    .lean()
}

// ==========================================
// REVIEW AND DIAGNOSTICS
// ==========================================

export async function reviewPendingNews() {
  const articles = await getPendingArticles()

  const results = articles.map(article => ({
    id: article._id.toString(),
    title: article.title,
    source: article.source,
    impactLevel: article.impactLevel,
    ...screenNewsArticle(article),
  }))

  const rejectedSources = new Map()
  const rejectionReasons = new Map()

  for (const result of results) {
    for (const reason of result.reasons) {
      rejectionReasons.set(
        reason,
        (rejectionReasons.get(reason) || 0) + 1
      )
    }

    if (!result.trustedSource) {
      const source =
        normalizeSource(result.source) ||
        'unknown'

      rejectedSources.set(
        source,
        (rejectedSources.get(source) || 0) + 1
      )
    }
  }

  console.log('[News Verification]', {
    checked: results.length,

    eligible: results.filter(
      article => article.eligible
    ).length,

    breakingCandidates: results.filter(
      article => article.breakingCandidate
    ).length,

    rejectionReasons:
      Object.fromEntries(rejectionReasons),

    unapprovedSources:
      Object.fromEntries(rejectedSources),
  })

  return results
}

// ==========================================
// MANUAL APPROVAL COMPATIBILITY
// ==========================================

export async function approveNewsArticle(
  articleId,
  { editorialConfirmed = false } = {}
) {
  if (editorialConfirmed !== true) {
    throw new Error(
      'Editorial verification is required'
    )
  }

  const article = await NewsArticle.findById(
    articleId
  )

  if (!article) {
    throw new Error('Article not found')
  }

  if (article.status !== 'draft') {
    throw new Error('Article is not a draft')
  }

  const screening = screenNewsArticle(article)

  if (!screening.eligible) {
    throw new Error(
      screening.reasons.join(', ')
    )
  }

  article.status = 'published'
  article.verified = true

  article.breakingCandidate =
    screening.breakingCandidate

  await article.save()

  return article
}

// ==========================================
// AUTOMATIC PUBLICATION
// ==========================================

export async function autoPublishNews() {
  if (process.env.NEWS_AUTO_PUBLISH !== 'true') {
    return { disabled: true }
  }

  let published = 0
  let skipped = 0
  let breakingCandidates = 0

  const articles = await getPendingArticles()

  for (const article of articles) {
    const screening = screenNewsArticle(article)

    if (!screening.eligible) {
      skipped++
      continue
    }

    const result = await NewsArticle.updateOne(
      {
        _id: article._id,
        status: 'draft',
        verified: false,
      },
      {
        $set: {
          status: 'published',
          verified: false,

          breakingCandidate:
            screening.breakingCandidate,
        },
      }
    )

    if (result.modifiedCount > 0) {
      published++

      console.log(
        '[Auto Publish] Published:',
        article.titleKm
      )

      if (screening.breakingCandidate) {
        breakingCandidates++
      }
    }
  }

  const stats = {
    checked: articles.length,
    published,
    skipped,
    breakingCandidates,
  }

  console.log('[Auto Publish] Completed', stats)

  return stats
}
