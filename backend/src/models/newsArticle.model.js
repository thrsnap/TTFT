
import mongoose from 'mongoose'

// ==========================================
// AFFECTED FINANCIAL ASSETS
// ==========================================

const affectedAssetSchema =
  new mongoose.Schema(
    {
      symbol: {
        type: String,
        required: true,
        uppercase: true,
        trim: true,
      },

      sentiment: {
        type: String,

        enum: [
          'bullish',
          'bearish',
          'neutral',
          'uncertain',
        ],

        default: 'uncertain',
      },
    },

    {
      _id: false,
    }
  )

// ==========================================
// NEWS ARTICLE SCHEMA
// ==========================================

const newsArticleSchema =
  new mongoose.Schema(
    {
      title: {
        type: String,
        required: true,
      },

      titleKm: {
        type: String,
        required: true,
      },

      summaryEn: {
        type: String,
        default: '',
      },

      summaryKm: {
        type: String,
        default: '',
      },

      category: {
        type: String,

        enum: [
          'world',
          'gold',
          'forex',
          'crypto',
          'technology',
          'geopolitics',
          'economy',
          'cybersecurity',
        ],

        default: 'world',

        index: true,
      },

      // ====================================
      // NEWS IMAGE
      // ====================================

      image: {
        type: String,
        default: '',
      },

      imageSource: {
        type: String,

        enum: [
          '',
          'rss',
          'publisher',
          'fallback',
        ],

        default: '',
      },

      // ====================================
      // AUTOMATIC IMAGE RECOVERY
      // ====================================

      imageRecoveryAttempts: {
        type: Number,
        default: 0,
        min: 0,
      },

      imageRecoveryLastAt: {
        type: Date,
        default: null,
      },

      imageRecoveryNextAt: {
        type: Date,
        default: null,
      },

      imageRecoveryLastError: {
        type: String,
        default: '',
      },

      imageRecoveredAt: {
        type: Date,
        default: null,
      },

      // ====================================
      // ARTICLE AND PUBLISHER LINKS
      // ====================================

      link: {
        type: String,
        required: true,
        unique: true,
      },

      originalUrl: {
        type: String,
        default: '',
      },

      source: {
        type: String,
        required: true,
      },

      sourceUrl: {
        type: String,
        default: '',
      },

      publishedAt: {
        type: Date,
        default: null,
        index: true,
      },

      // ====================================
      // MARKET IMPACT ANALYSIS
      // ====================================

      impactLevel: {
        type: String,

        enum: [
          'high',
          'medium',
          'low',
          'none',
        ],

        default: 'none',
      },

      affectedAssets: {
        type: [affectedAssetSchema],
        default: [],
      },

      reasonEn: {
        type: String,
        default: '',
      },

      reasonKm: {
        type: String,
        default: '',
      },

      breakingCandidate: {
        type: Boolean,
        default: false,
      },

      // ====================================
      // VERIFICATION
      // ====================================

      verified: {
        type: Boolean,
        default: false,
      },

      status: {
        type: String,

        enum: [
          'draft',
          'published',
          'rejected',
        ],

        default: 'draft',

        index: true,
      },

      analyzedAt: {
        type: Date,
        default: Date.now,
      },
    },

    {
      timestamps: true,
    }
  )

// ==========================================
// DATABASE INDEXES
// ==========================================

newsArticleSchema.index({
  status: 1,
  publishedAt: -1,
})

newsArticleSchema.index({
  category: 1,
  publishedAt: -1,
})

// Automatic image recovery index

newsArticleSchema.index({
  status: 1,
  imageRecoveryNextAt: 1,
  publishedAt: -1,
})

// ==========================================
// EXPORT MODEL
// ==========================================

export default mongoose.models.NewsArticle ||
  mongoose.model(
    'NewsArticle',
    newsArticleSchema
  )
