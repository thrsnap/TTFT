
import mongoose from 'mongoose'

const breakingNewsSchema = new mongoose.Schema({
  articleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'NewsArticle',
    required: true,
    unique: true,
  },

  priority: {
    type: Number,
    min: 0,
    max: 100,
    default: 0,
  },

  isActive: {
    type: Boolean,
    default: true,
  },

  telegramSent: {
    type: Boolean,
    default: false,
  },

  expiresAt: {
    type: Date,
    default: () =>
      new Date(Date.now() + 24 * 60 * 60 * 1000),
  },
}, {
  timestamps: true,
})

breakingNewsSchema.index({
  isActive: 1,
  createdAt: -1,
})

breakingNewsSchema.index({
  expiresAt: 1,
}, {
  expireAfterSeconds: 0,
})

export default mongoose.models.BreakingNews ||
  mongoose.model('BreakingNews', breakingNewsSchema)
