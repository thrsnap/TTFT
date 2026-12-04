
import { Router } from 'express'

import NewsArticle from '../models/newsArticle.model.js'
import BreakingNews from '../models/breakingNews.model.js'

import {
  qualifiesForBreakingNews,
} from '../services/newsTranslation.service.js'

const router = Router()

const CATEGORIES = [
  'world',
  'gold',
  'forex',
  'crypto',
  'technology',
  'geopolitics',
  'economy',
  'cybersecurity',
]

const BREAKING_CATEGORIES = [
  'gold',
  'forex',
  'crypto',
  'economy',
  'geopolitics',
  'world',
  'technology',
  'cybersecurity',
]

function getNumber(value, fallback, min, max) {
  const number = Number(value)

  return Number.isFinite(number)
    ? Math.max(
        min,
        Math.min(max, Math.floor(number))
      )
    : fallback
}

function formatArticle(article) {
  return {
    ...article,

    analysisType: 'ai-generated',

    verificationStatus: article.verified
      ? 'verified'
      : 'unverified',
  }
}

// ==========================================
// BALANCED BREAKING NEWS DISPLAY
// ==========================================

function balanceBreakingArticles(
  articles,
  limit
) {
  const groups = new Map(
    BREAKING_CATEGORIES.map(
      category => [category, []]
    )
  )

  for (const article of articles) {
    const category = groups.has(article.category)
      ? article.category
      : 'world'

    groups.get(category).push(article)
  }

  const selected = []

  const seenIds = new Set()

  while (selected.length < limit) {
    let added = false

    for (const category of BREAKING_CATEGORIES) {
      if (selected.length >= limit) {
        break
      }

      const group = groups.get(category)

      if (!group?.length) {
        continue
      }

      const article = group.shift()

      const id = String(article._id)

      if (seenIds.has(id)) {
        added = true
        continue
      }

      seenIds.add(id)

      selected.push(article)

      added = true
    }

    if (!added) break
  }

  return selected.sort((a, b) =>
    new Date(b.publishedAt) -
    new Date(a.publishedAt)
  )
}

// ==========================================
// BREAKING NEWS API
// ==========================================

router.get('/breaking', async (req, res) => {
  try {
    const now = new Date()

    const maxAgeHours = getNumber(
      process.env.BREAKING_NEWS_MAX_AGE_HOURS || 24,
      24,
      1,
      24
    )

    const cutoff = new Date(
      Date.now() -
      maxAgeHours * 3600000
    )

    const configuredLimit = getNumber(
      process.env.BREAKING_NEWS_LIMIT || 20,
      20,
      1,
      20
    )

    const limit = getNumber(
      req.query.limit || configuredLimit,
      configuredLimit,
      1,
      configuredLimit
    )

    const category = req.query.category || 'all'

    if (
      category !== 'all' &&
      !CATEGORIES.includes(category)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category',
      })
    }

    const articleMatch = {
      status: 'published',
      breakingCandidate: true,
      impactLevel: 'high',

      publishedAt: {
        $gte: cutoff,
        $lte: now,
      },
    }

    if (category !== 'all') {
      articleMatch.category = category
    }

    const breaking = await BreakingNews.find({
      isActive: true,
      expiresAt: { $gt: now },
    })
      .populate({
        path: 'articleId',
        match: articleMatch,
      })
      .lean()

    const articles = breaking
      .filter(item =>
        item.articleId &&
        qualifiesForBreakingNews(item.articleId)
      )
      .map(item => ({
        ...formatArticle(item.articleId),

        priority: item.priority,

        isBreaking: true,
      }))
      .sort((a, b) =>
        new Date(b.publishedAt) -
        new Date(a.publishedAt)
      )

    const news = category === 'all'
      ? balanceBreakingArticles(
          articles,
          limit
        )
      : articles.slice(0, limit)

    const categoryCounts = {}

    for (const article of news) {
      categoryCounts[article.category] =
        (categoryCounts[article.category] || 0) + 1
    }

    res.json({
      success: true,

      total: news.length,

      available: articles.length,

      limit,

      categoryCounts,

      news,
    })

  } catch (error) {
    console.error(
      '[Breaking News API]',
      error.message
    )

    res.status(500).json({
      success: false,
      message: 'Unable to load breaking news',
    })
  }
})

// ==========================================
// LATEST ARTICLES
// ==========================================

router.get('/latest', async (req, res) => {
  try {
    const page = Math.min(
      1000,
      Math.max(
        1,
        parseInt(req.query.page, 10) || 1
      )
    )

    const defaultLimit =
      parseInt(
        process.env.LATEST_NEWS_LIMIT,
        10
      ) || 10

    const limit = Math.min(
      50,
      Math.max(
        1,
        parseInt(req.query.limit, 10) ||
        defaultLimit
      )
    )

    const category =
      req.query.category || 'all'

    const filter = {
      status: 'published',
    }

    if (category !== 'all') {
      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category',
        })
      }

      filter.category = category
    }

    const [articles, total] =
      await Promise.all([
        NewsArticle.find(filter)
          .sort({
            publishedAt: -1,
            _id: -1,
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),

        NewsArticle.countDocuments(filter),
      ])

    const news = articles.map(formatArticle)

    res.json({
      success: true,
      news,

      pagination: {
        page,
        limit,
        total,

        totalPages: Math.ceil(total / limit),

        hasMore: page * limit < total,
      },
    })

  } catch (error) {
    console.error(
      '[Latest News API]',
      error.message
    )

    res.status(500).json({
      success: false,
      message: 'Unable to load latest articles',
    })
  }
})

// ==========================================
// ARTICLE DETAILS
// ==========================================

router.get('/article/:id', async (req, res) => {
  try {
    const { id } = req.params

    if (!/^[a-fA-F0-9]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid article ID',
      })
    }

    const article = await NewsArticle.findOne({
      _id: id,
      status: 'published',
    }).lean()

    if (!article) {
      return res.status(404).json({
        success: false,
        message: 'Article not found',
      })
    }

    res.json({
      success: true,

      article: formatArticle(article),
    })

  } catch (error) {
    console.error(
      '[Article API]',
      error.message
    )

    res.status(500).json({
      success: false,
      message: 'Unable to load article',
    })
  }
})

export default router
