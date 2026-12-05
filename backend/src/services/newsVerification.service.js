
import NewsArticle from '../models/newsArticle.model.js'

import {
  qualifiesForBreakingNews,
} from './newsTranslation.service.js'

// ==========================================
// APPROVED PUBLISHERS AND DOMAINS
// ==========================================

const PUBLISHERS = [
  // International news

  ['reuters', ['reuters.com']],
  ['bloomberg', ['bloomberg.com']],
  ['ap news', ['apnews.com']],
  ['bbc', ['bbc.com', 'bbc.co.uk']],
  ['the guardian', ['theguardian.com']],
  ['al jazeera', ['aljazeera.com']],
  ['cnn', ['cnn.com']],
  ['cbs news', ['cbsnews.com']],
  ['abc news', ['abcnews.go.com']],
  ['nbc news', ['nbcnews.com']],
  ['the independent', ['independent.co.uk']],
  ['the telegraph', ['telegraph.co.uk']],
  ['axios', ['axios.com']],
  ['politico', ['politico.com']],
  ['time', ['time.com']],
  ['usa today', ['usatoday.com']],
  ['dw', ['dw.com']],
  ['france 24', ['france24.com']],
  ['the hindu', ['thehindu.com']],
  ['the straits times', ['straitstimes.com']],
  ['the globe and mail', ['theglobeandmail.com']],
  ['the national', ['thenationalnews.com']],

  // Global financial news

  ['cnbc', ['cnbc.com']],
  ['financial times', ['ft.com']],
  ['wall street journal', ['wsj.com']],
  ['marketwatch', ['marketwatch.com']],
  ['investing.com', ['investing.com']],
  ['yahoo finance', ['finance.yahoo.com']],
  ['business insider', ['businessinsider.com']],
  ['markets insider', ['markets.businessinsider.com']],
  ['fortune', ['fortune.com']],
  ['forbes', ['forbes.com']],
  ['barrons', ['barrons.com']],
  ['the economist', ['economist.com']],
  ['financial post', ['financialpost.com']],
  ['morningstar', ['morningstar.com']],
  ['nasdaq', ['nasdaq.com']],
  ['s&p global', ['spglobal.com']],
  ['the economic times', ['economictimes.indiatimes.com']],
  ['business standard', ['business-standard.com']],
  ['the business times', ['businesstimes.com.sg']],
  ['nikkei asia', ['asia.nikkei.com']],
  ['south china morning post', ['scmp.com']],
  ['the japan times', ['japantimes.co.jp']],

  // Additional financial news sources

  ['livemint', ['livemint.com']],
  ['businessline', ['thehindubusinessline.com']],
  ['the financial express', ['financialexpress.com']],
  ['marketplace', ['marketplace.org']],
  ['the fiscal times', ['thefiscaltimes.com']],
  ['the malaysian reserve', ['themalaysianreserve.com']],

  // Gold, Forex and commodities

  ['kitco', ['kitco.com']],
  ['fxstreet', ['fxstreet.com']],
  ['fxempire', ['fxempire.com']],
  ['dailyfx', ['dailyfx.com']],
  ['forexlive', ['forexlive.com']],
  ['investinglive', ['investinglive.com']],
  ['oilprice.com', ['oilprice.com']],
  ['cme group', ['cmegroup.com']],
  ['forex.com', ['forex.com']],
  ['energy intelligence', ['energyintel.com']],

  // Cryptocurrency

  ['coindesk', ['coindesk.com']],
  ['cointelegraph', ['cointelegraph.com']],
  ['the block', ['theblock.co']],
  ['decrypt', ['decrypt.co']],
  ['cryptoslate', ['cryptoslate.com']],
  ['blockworks', ['blockworks.co']],
  ['bitcoin magazine', ['bitcoinmagazine.com']],
  ['bitcoin.com news', ['news.bitcoin.com']],
  ['dl news', ['dlnews.com']],
  ['cryptonews', ['cryptonews.com']],
  ['crypto news', ['crypto.news']],
  ['cryptopotato', ['cryptopotato.com']],
  ['beincrypto', ['beincrypto.com']],
  ['ambcrypto', ['ambcrypto.com']],
  ['coinmarketcap', ['coinmarketcap.com']],
  ['the defiant', ['thedefiant.io']],

  // Technology and cybersecurity

  ['the hacker news', ['thehackernews.com']],
  ['bleepingcomputer', ['bleepingcomputer.com']],
  ['techcrunch', ['techcrunch.com']],
  ['wired', ['wired.com']],
  ['ars technica', ['arstechnica.com']],
  ['the verge', ['theverge.com']],

  // Official economic institutions

  ['federal reserve', ['federalreserve.gov']],
  ['european central bank', ['ecb.europa.eu']],
  ['bank of england', ['bankofengland.co.uk']],
  ['bank of japan', ['boj.or.jp']],
  ['bank of canada', ['bankofcanada.ca']],
  ['reserve bank of australia', ['rba.gov.au']],
  ['reserve bank of new zealand', ['rbnz.govt.nz']],
  ['swiss national bank', ['snb.ch']],
  ['international monetary fund', ['imf.org']],
  ['world bank', ['worldbank.org']],
  ['u.s. bureau of labor statistics', ['bls.gov']],
  ['bureau of economic analysis', ['bea.gov']],
  ['eurostat', ['ec.europa.eu']],
  ['office for national statistics', ['ons.gov.uk']],
  ['statistics canada', ['statcan.gc.ca']],
  ['australian bureau of statistics', ['abs.gov.au']],
  ['stats nz', ['stats.govt.nz']],
  ['people bank of china', ['pbc.gov.cn']],

  // Additional official financial sources

  ['u.s. treasury', ['treasury.gov']],
  ['u.s. census bureau', ['census.gov']],
  ['u.s. department of labor', ['dol.gov']],
  ['securities and exchange commission', ['sec.gov']],
  ['commodity futures trading commission', ['cftc.gov']],
  ['energy information administration', ['eia.gov']],
  ['international energy agency', ['iea.org']],
  ['opec', ['opec.org']],
  ['bank for international settlements', ['bis.org']],
]

// ==========================================
// BUILD TRUSTED PUBLISHER INDEX
// ==========================================

const TRUSTED_SOURCES = new Set(
  PUBLISHERS.map(([name]) => name)
)

const DOMAIN_ALIASES = new Map()

for (const [name, domains] of PUBLISHERS) {
  for (const domain of domains) {
    DOMAIN_ALIASES.set(domain, name)
  }
}

const APPROVED_DOMAINS = [
  ...DOMAIN_ALIASES.keys(),
].sort((a, b) => b.length - a.length)

// ==========================================
// PUBLISHER NAME ALIASES
// ==========================================

const SOURCE_ALIASES = new Map([
  ['associated press', 'ap news'],
  ['associated press news', 'ap news'],
  ['ap', 'ap news'],

  ['bbc news', 'bbc'],
  ['bbc business', 'bbc'],

  ['cnn business', 'cnn'],
  ['cnbc international', 'cnbc'],

  ['the wall street journal', 'wall street journal'],

  ['kitco news', 'kitco'],
  ['investing', 'investing.com'],

  ['yahoo! finance', 'yahoo finance'],
  ['yahoo finance uk', 'yahoo finance'],
  ['yahoo finance canada', 'yahoo finance'],

  ['the business insider', 'business insider'],

  ['financial times - ft', 'financial times'],

  ['barron s', 'barrons'],

  ['crypto.news', 'crypto news'],

  ['bitcoin.com', 'bitcoin.com news'],
  ['coin telegraph', 'cointelegraph'],

  ['bleeping computer', 'bleepingcomputer'],

  ['the federal reserve', 'federal reserve'],
  ['federal reserve board', 'federal reserve'],

  ['us bureau of labor statistics',
    'u.s. bureau of labor statistics'],

  ['bureau of labor statistics',
    'u.s. bureau of labor statistics'],

  ['u.s. bureau of economic analysis',
    'bureau of economic analysis'],

  ['imf', 'international monetary fund'],
  ['ecb', 'european central bank'],

  ['business times', 'the business times'],

  ['peoples bank of china', 'people bank of china'],

  ['the hindu businessline', 'businessline'],
  ['hindu businessline', 'businessline'],
  ['mint', 'livemint'],

  ['financial express', 'the financial express'],

  ['cme', 'cme group'],

  ['deutsche welle', 'dw'],

  ['the marketplace', 'marketplace'],

  ['us treasury', 'u.s. treasury'],
  ['department of the treasury', 'u.s. treasury'],

  ['us census bureau', 'u.s. census bureau'],

  ['us department of labor',
    'u.s. department of labor'],

  ['sec', 'securities and exchange commission'],

  ['cftc', 'commodity futures trading commission'],

  ['eia', 'energy information administration'],

  ['iea', 'international energy agency'],

  ['bis', 'bank for international settlements'],
])

// ==========================================
// PUBLISHER NAME NORMALIZATION
// ==========================================

function normalizeSource(source) {
  const normalized = String(source || '')
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/$/, '')
    .replace(/\s+/g, ' ')

  return (
    SOURCE_ALIASES.get(normalized) ||
    DOMAIN_ALIASES.get(normalized) ||
    normalized
  )
}

// ==========================================
// PUBLISHER DOMAIN VALIDATION
// ==========================================

function getPublisherFromUrl(value) {
  if (
    typeof value !== 'string' ||
    !value.trim()
  ) {
    return ''
  }

  try {
    const url = new URL(value)

    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      return ''
    }

    const hostname = url.hostname
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/\.$/, '')

    for (const domain of APPROVED_DOMAINS) {
      if (
        hostname === domain ||
        hostname.endsWith(`.${domain}`)
      ) {
        return DOMAIN_ALIASES.get(domain)
      }
    }

    return ''

  } catch {
    return ''
  }
}

// ==========================================
// TRUSTED PUBLISHER CHECK
// ==========================================

export function isTrustedSource(
  source,
  sourceUrl = ''
) {
  // If a publisher URL is available, require
  // it to match an approved domain.

  if (sourceUrl) {
    const publisher =
      getPublisherFromUrl(sourceUrl)

    return TRUSTED_SOURCES.has(
      publisher
    )
  }

  // Compatibility with older database
  // articles and RSS entries without URLs.

  return TRUSTED_SOURCES.has(
    normalizeSource(source)
  )
}

// ==========================================
// IRRELEVANT AND PROMOTIONAL NEWS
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
  /\bpaid promotion\b/i,
  /\bguaranteed returns?\b/i,
  /\bbest crypto presales?\b/i,
  /\bbest coins to buy\b/i,
  /\baffiliate promotion\b/i,
  /\bdeposit bonus\b/i,
  /\bbroker bonus\b/i,
]

// ==========================================
// GLOBAL MARKET RELEVANCE
// ==========================================

const MARKET_PATTERNS = [
  // Gold and precious metals

  /\bgold\b/i,
  /\bxauusd\b/i,
  /\bxau\b/i,
  /\bbullion\b/i,
  /\bprecious metals?\b/i,
  /\bsilver\b/i,
  /\bxagusd\b/i,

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
  /\baudusd\b/i,
  /\busdcad\b/i,
  /\bnzdusd\b/i,
  /\busdchf\b/i,
  /\busdcny\b/i,
  /\busdcnh\b/i,
  /\beurjpy\b/i,
  /\bgbpjpy\b/i,
  /\bexchange rates?\b/i,

  // Cryptocurrency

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

  // Central banks and monetary policy

  /\bfederal reserve\b/i,
  /\bfed\b/i,
  /\bfomc\b/i,
  /\becb\b/i,
  /\bboj\b/i,
  /\bboe\b/i,
  /\bcentral banks?\b/i,
  /\bbank of japan\b/i,
  /\bbank of england\b/i,
  /\bbank of canada\b/i,
  /\breserve bank of australia\b/i,
  /\breserve bank of new zealand\b/i,
  /\bswiss national bank\b/i,
  /\beuropean central bank\b/i,
  /\bmonetary policy\b/i,
  /\binterest rates?\b/i,
  /\brate cuts?\b/i,
  /\brate hikes?\b/i,
  /\brate decisions?\b/i,
  /\bpolicy rates?\b/i,

  // Economic indicators

  /\binflation\b/i,
  /\bcpi\b/i,
  /\bppi\b/i,
  /\bpce\b/i,
  /\bgdp\b/i,
  /\bnfp\b/i,
  /\bnonfarm payrolls?\b/i,
  /\bpayrolls\b/i,
  /\bunemployment\b/i,
  /\bjobs report\b/i,
  /\bjobless claims\b/i,
  /\bretail sales\b/i,
  /\bmanufacturing\b/i,
  /\bpurchasing managers\b/i,
  /\bpmi\b/i,
  /\brecession\b/i,
  /\btreasury yields?\b/i,
  /\bbond yields?\b/i,
  /\bfinancial cris[ie]s\b/i,
  /\bbanking crisis\b/i,
  /\bsovereign debt\b/i,
  /\beconomic growth\b/i,
  /\btrade balance\b/i,
  /\bconsumer confidence\b/i,
  /\blabor market\b/i,
  /\blabour market\b/i,
  /\bemployment data\b/i,
  /\bconsumer prices?\b/i,
  /\bproducer prices?\b/i,
  /\bgovernment debt\b/i,
  /\bfiscal policy\b/i,

  // Geopolitical events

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
  /\bglobal trade\b/i,
  /\btrade agreements?\b/i,
  /\btrade deals?\b/i,
  /\btrade disputes?\b/i,
  /\bmilitary strikes?\b/i,

  // Energy

  /\bcrude oil\b/i,
  /\boil prices?\b/i,
  /\bopec\b/i,
  /\bbrent\b/i,
  /\bwti\b/i,
  /\benergy crisis\b/i,
  /\boil supply\b/i,
  /\bshipping disruption\b/i,
  /\boil production\b/i,
  /\benergy supply\b/i,

  // Financial markets

  /\bstock markets?\b/i,
  /\bfinancial markets?\b/i,
  /\bmarket sell-?off\b/i,
  /\bmarket rally\b/i,
  /\betf inflows?\b/i,
  /\betf outflows?\b/i,
  /\bbank failure\b/i,
  /\bsovereign default\b/i,
  /\bsupply chain disruption\b/i,
  /\bmarket crash\b/i,
  /\bfinancial instability\b/i,
  /\bcapital flows?\b/i,
  /\bmarket volatility\b/i,
]

// ==========================================
// HIGH PRIORITY NEWS
// ==========================================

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
  /\bdefault\b/i,
  /\bbank failure\b/i,
  /\bmarket turmoil\b/i,
  /\bmarket sell-?off\b/i,
  /\bpolicy decision\b/i,
  /\bmisses expectations\b/i,
  /\bbeats expectations\b/i,
  /\bsupply cuts?\b/i,
]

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

  return (
    age >= 0 &&
    age <= 24 * 60 * 60 * 1000
  )
}

function isRelevant(article) {
  const title = String(
    article?.title || ''
  )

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
// FINANCIAL MARKET RELEVANCE
// ==========================================

export function isMarketRelevant(article) {
  const title = String(
    article?.title || ''
  )

  return MARKET_PATTERNS.some(
    pattern => pattern.test(title)
  )
}

// ==========================================
// BREAKING NEWS PRIORITY
// ==========================================

export function getBreakingPriority(article) {
  const title = String(
    article?.title || ''
  )

  let score = 0

  if (
    isTrustedSource(
      article?.source,
      article?.sourceUrl
    )
  ) {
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
    article?.source,
    article?.sourceUrl
  )

  if (!hasBasicContent(article)) {
    reasons.push(
      'Missing or invalid RSS content'
    )
  }

  if (!isRecent(article)) {
    reasons.push(
      'Outdated or invalid publication date'
    )
  }

  if (!isRelevant(article)) {
    reasons.push(
      'Irrelevant or promotional article'
    )
  }

  if (!trustedSource) {
    reasons.push(
      'Publisher not in approved source list'
    )
  }

  if (
    breakingOnly &&
    !isMarketRelevant(article)
  ) {
    reasons.push(
      'No relevant financial market headline'
    )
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

  const rejectedPublishers = new Map()

  for (const article of articles) {
    const screening = screenBeforeAI(
      article,
      { breakingOnly }
    )

    if (!screening.eligible) {
      if (!screening.trustedSource) {
        const publisher = [
          article?.source || 'Unknown',

          article?.sourceUrl ||
            'No source URL',
        ].join(' | ')

        rejectedPublishers.set(
          publisher,
          (
            rejectedPublishers.get(
              publisher
            ) || 0
          ) + 1
        )
      }

      for (const reason of screening.reasons) {
        rejected.set(
          reason,
          (rejected.get(reason) || 0) + 1
        )
      }

      continue
    }

    const publisher =
      getPublisherFromUrl(
        article.sourceUrl
      ) ||
      normalizeSource(article.source)

    accepted.push({
      article: {
        ...article,
        source: publisher,
      },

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
    mode: breakingOnly
      ? 'breaking'
      : 'latest',

    received: articles.length,

    accepted: accepted.length,

    rejected:
      articles.length - accepted.length,

    rejectionReasons:
      Object.fromEntries(rejected),

    rejectedPublishers:
      Object.fromEntries(rejectedPublishers),
  })

  return accepted.map(
    item => item.article
  )
}

// ==========================================
// POST-AI SCREENING
// ==========================================

export function screenNewsArticle(article) {
  const screening = screenBeforeAI(
    article
  )

  const reasons = [
    ...screening.reasons,
  ]

  if (!hasValidContent(article)) {
    reasons.push(
      'Incomplete translated content'
    )
  }

  const eligible =
    reasons.length === 0

  return {
    eligible,

    trustedSource:
      screening.trustedSource,

    breakingCandidate:
      eligible &&
      isMarketRelevant(article) &&
      qualifiesForBreakingNews(article),

    reasons,
  }
}

// ==========================================
// GET PENDING ARTICLES
// ==========================================

async function getPendingArticles() {
  const now = new Date()

  const cutoff = new Date(
    Date.now() -
    24 * 60 * 60 * 1000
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
  const articles =
    await getPendingArticles()

  const results = articles.map(article => ({
    id: article._id.toString(),

    title: article.title,

    source: article.source,

    sourceUrl: article.sourceUrl || '',

    impactLevel: article.impactLevel,

    ...screenNewsArticle(article),
  }))

  const rejectedSources = new Map()

  const rejectionReasons = new Map()

  for (const result of results) {
    for (const reason of result.reasons) {
      rejectionReasons.set(
        reason,
        (
          rejectionReasons.get(reason) || 0
        ) + 1
      )
    }

    if (!result.trustedSource) {
      const source = [
        result.source || 'Unknown',
        result.sourceUrl || 'No source URL',
      ].join(' | ')

      rejectedSources.set(
        source,
        (
          rejectedSources.get(source) || 0
        ) + 1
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
// MANUAL APPROVAL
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

  const article =
    await NewsArticle.findById(articleId)

  if (!article) {
    throw new Error('Article not found')
  }

  if (article.status !== 'draft') {
    throw new Error(
      'Article is not a draft'
    )
  }

  const screening = screenNewsArticle(
    article
  )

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
  if (
    process.env.NEWS_AUTO_PUBLISH !== 'true'
  ) {
    return {
      disabled: true,
    }
  }

  let published = 0
  let skipped = 0
  let breakingCandidates = 0

  const articles =
    await getPendingArticles()

  for (const article of articles) {
    const screening =
      screenNewsArticle(article)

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

  console.log(
    '[Auto Publish] Completed',
    stats
  )

  return stats
}
// ==========================================
// PUBLISHER DIVERSITY
// ==========================================

export function getPublisherKey(article) {
  return (
    getPublisherFromUrl(article?.sourceUrl) ||
    normalizeSource(article?.source) ||
    'unknown'
  )
}

// ==========================================
// RECOVER APPROVED PUBLISHER URLS
// ==========================================

export function getApprovedPublisherUrls(source) {
  const publisher = normalizeSource(source)

  const entry = PUBLISHERS.find(
    ([name]) => name === publisher
  )

  if (!entry) {
    return []
  }

  return entry[1].map(
    domain => `https://${domain}/`
  )
}