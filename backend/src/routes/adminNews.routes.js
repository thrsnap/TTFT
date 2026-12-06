
import { Router } from 'express'

import NewsArticle from '../models/newsArticle.model.js'
import BreakingNews from '../models/breakingNews.model.js'

import { requireUser } from '../controllers/auth.controller.js'
import requireAdmin from '../middleware/requireAdmin.js'

import {
  screenNewsArticle,
  approveNewsArticle,
} from '../services/newsVerification.service.js'

import {
  updateBreakingNews,
} from '../services/breakingNews.service.js'

const router = Router()

// Protect all admin news endpoints.
router.use(requireUser, requireAdmin)

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')

  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (
      req.get('X-CMM-Request') !== '1' ||
      !req.is('application/json')
    ) {
      return res.status(403).json({
        success: false,
        message: 'Request not allowed',
      })
    }
  }

  next()
})

function isValidId(id) {
  return /^[a-fA-F0-9]{24}$/.test(id)
}

// ==========================================
// GET NEWS ARTICLES
// ==========================================

router.get('/', async (req, res) => {
  try {
    const status = req.query.status || 'draft'

    const allowedStatuses = [
      'all',
      'draft',
      'published',
      'rejected',
    ]

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status',
      })
    }

    const filter =
      status === 'all' ? {} : { status }

    const page = Math.min(
      1000,
      Math.max(1, parseInt(req.query.page, 10) || 1)
    )

    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit, 10) || 20)
    )

    const [articles, total] = await Promise.all([
      NewsArticle.find(filter)
        .sort({ publishedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      NewsArticle.countDocuments(filter),
    ])

    const news = articles.map(article => ({
      ...article,
      screening: screenNewsArticle(article),
    }))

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
    console.error('[Admin News]', error.message)

    res.status(500).json({
      success: false,
      message: 'Unable to load articles',
    })
  }
})

// ==========================================
// NEWS STATISTICS
// ==========================================

router.get('/stats', async (req, res) => {
  try {
    const [
      total,
      drafts,
      published,
      rejected,
      breaking,
    ] = await Promise.all([
      NewsArticle.countDocuments(),

      NewsArticle.countDocuments({
        status: 'draft',
      }),

      NewsArticle.countDocuments({
        status: 'published',
      }),

      NewsArticle.countDocuments({
        status: 'rejected',
      }),

      BreakingNews.countDocuments({
        isActive: true,
        expiresAt: { $gt: new Date() },
      }),
    ])

    res.json({
      success: true,
      stats: {
        total,
        drafts,
        published,
        rejected,
        breaking,
      },
    })

  } catch (error) {
    console.error('[Admin News Stats]', error.message)

    res.status(500).json({
      success: false,
      message: 'Unable to load statistics',
    })
  }
})

// ==========================================
// APPROVE AND PUBLISH ARTICLE
// ==========================================

router.patch('/:id/approve', async (req, res) => {
  const { id } = req.params

  if (!isValidId(id)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid article ID',
    })
  }

  if (req.body?.editorialConfirmed !== true) {
    return res.status(400).json({
      success: false,
      message: 'Editorial verification is required',
    })
  }

  try {
    const article = await approveNewsArticle(id, {
      editorialConfirmed: true,
    })

    let breakingUpdatePending = false

    try {
      const result = await updateBreakingNews()

      breakingUpdatePending = Boolean(result?.skipped)

    } catch (error) {
      breakingUpdatePending = true

      console.error(
        '[Admin News] Breaking update failed:',
        error.message
      )
    }

    res.json({
      success: true,
      message: 'Article published successfully',
      article,
      breakingUpdatePending,
    })

  } catch (error) {
    console.error('[Admin News Approval]', error.message)

    const knownError =
      /Article not found|not a draft|Incomplete article|outdated|Irrelevant article|additional review/i
        .test(error.message)

    res.status(
      error.message === 'Article not found'
        ? 404
        : knownError ? 400 : 500
    ).json({
      success: false,
      message: knownError
        ? error.message
        : 'Unable to publish article',
    })
  }
})

// ==========================================
// REJECT ARTICLE
// ==========================================

router.patch('/:id/reject', async (req, res) => {
  try {
    const { id } = req.params

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid article ID',
      })
    }

    const article = await NewsArticle.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'rejected',
          verified: false,
          breakingCandidate: false,
        },
      },
      {
        returnDocument: 'after',
        runValidators: true,
      }
    )

    if (!article) {
      return res.status(404).json({
        success: false,
        message: 'Article not found',
      })
    }

    await BreakingNews.updateMany(
      { articleId: id },
      { $set: { isActive: false } }
    )

    res.json({
      success: true,
      message: 'Article rejected',
      article,
    })

  } catch (error) {
    console.error('[Admin News Rejection]', error.message)

    res.status(500).json({
      success: false,
      message: 'Unable to reject article',
    })
  }
})

export default router
