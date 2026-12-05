
import mongoose from 'mongoose'

import NewsArticle from '../src/models/newsArticle.model.js'

import {
  enrichNewsImage,
} from '../src/services/newsImage.service.js'

import {
  getApprovedPublisherUrls,
} from '../src/services/newsVerification.service.js'

const LIMIT = 30

const DELAY_MS = 1500

const APPLY = process.argv.includes('--apply')

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ==========================================
// FIND ARTICLES WITHOUT ORIGINAL IMAGES
// ==========================================

const missingImageFilter = {
  $or: [
    { image: '' },
    { image: null },
    { image: { $exists: false } },
    { image: /^\/images\/news\// },
  ],
}

// ==========================================
// RECOVER ORIGINAL PUBLISHER IMAGE
// ==========================================

async function recoverArticleImage(article) {
  const sourceUrls = article.sourceUrl
    ? [article.sourceUrl]
    : getApprovedPublisherUrls(article.source)

  if (!sourceUrls.length) {
    return null
  }

  for (const sourceUrl of sourceUrls) {
    const result = await enrichNewsImage({
      ...article,
      sourceUrl,
    })

    if (
      result.imageSource === 'publisher' ||
      result.imageSource === 'rss'
    ) {
      if (
        typeof result.image !== 'string' ||
        !result.image.startsWith('https://')
      ) {
        continue
      }

      return {
        image: result.image,
        imageSource: result.imageSource,
        originalUrl: result.originalUrl || '',
        sourceUrl,
      }
    }

    await sleep(DELAY_MS)
  }

  return null
}

// ==========================================
// BACKFILL OLD NEWS IMAGES
// ==========================================

async function backfillNewsImages() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing')
  }

  if (
    process.env.NEWS_IMAGE_FETCH_ENABLED !== 'true'
  ) {
    throw new Error(
      'News image fetching is disabled'
    )
  }

  await mongoose.connect(
    process.env.MONGODB_URI
  )

  console.log('[Backfill] MongoDB connected')

  console.log(
    '[Backfill] Mode:',
    APPLY ? 'UPDATE DATABASE' : 'DRY RUN'
  )

  let found = 0
  let updated = 0
  let skipped = 0
  let failed = 0
  let recoveredSources = 0

  try {
    const articles = await NewsArticle.find({
      status: 'published',
      ...missingImageFilter,
    })
      .sort({ publishedAt: -1 })
      .limit(LIMIT)
      .lean()

    console.log(
      '[Backfill] Articles selected:',
      articles.length
    )

    for (const article of articles) {
      try {
        console.log(
          '\n[Backfill] Processing:',
          article.title
        )

        console.log(
          '[Backfill] Publisher:',
          article.source
        )

        const result =
          await recoverArticleImage(article)

        if (!result) {
          skipped++

          console.log(
            '[Backfill] No publisher image available'
          )

          continue
        }

        found++

        if (!article.sourceUrl) {
          recoveredSources++
        }

        console.log(
          '[Backfill] Image found:',
          result.image
        )

        if (APPLY) {
          const update =
            await NewsArticle.updateOne(
              {
                _id: article._id,

                status: 'published',

                ...missingImageFilter,
              },

              {
                $set: {
                  image: result.image,

                  imageSource:
                    result.imageSource,

                  originalUrl:
                    result.originalUrl,

                  sourceUrl:
                    result.sourceUrl,
                },
              },

              {
                runValidators: true,
              }
            )

          updated += update.modifiedCount

          console.log(
            '[Backfill] Updated:',
            update.modifiedCount
          )
        }

      } catch (error) {
        failed++

        console.error(
          '[Backfill] Error:',
          error.message
        )

      } finally {
        await sleep(DELAY_MS)
      }
    }

    console.log('\n==========================')
    console.log('NEWS IMAGE BACKFILL RESULT')
    console.log('==========================')

    console.log({
      mode: APPLY ? 'apply' : 'dry-run',

      checked: articles.length,

      imagesFound: found,

      recoveredSources,

      updated,

      skipped,

      failed,
    })

  } finally {
    await mongoose.disconnect()

    console.log(
      '[Backfill] MongoDB disconnected'
    )
  }
}

backfillNewsImages().catch(error => {
  console.error(
    '[Backfill] Fatal error:',
    error
  )

  process.exitCode = 1
})
