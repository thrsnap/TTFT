
import mongoose from 'mongoose'

const affectedAssetSchema = new mongoose.Schema({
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
}, { _id: false })

const newsArticleSchema = new mongoose.Schema({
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

  image: {
    type: String,
    default: '',
  },

  link: {
    type: String,
    required: true,
    unique: true,
  },

  source: {
    type: String,
    required: true,
  },

  publishedAt: {
    type: Date,
    default: null,
    index: true,
  },

  impactLevel: {
    type: String,
    enum: ['high', 'medium', 'low', 'none'],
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

  verified: {
    type: Boolean,
    default: false,
  },

  status: {
    type: String,
    enum: ['draft', 'published', 'rejected'],
    default: 'draft',
    index: true,
  },

  analyzedAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
})

newsArticleSchema.index({
  status: 1,
  publishedAt: -1,
})

newsArticleSchema.index({
  category: 1,
  publishedAt: -1,
})

export default mongoose.models.NewsArticle ||
  mongoose.model('NewsArticle', newsArticleSchema)
