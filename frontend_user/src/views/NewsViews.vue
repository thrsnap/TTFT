<script setup>
import {
  computed,
  nextTick,
  ref,
  watch,
} from 'vue'

import LoadingImage from '../components/LoadingImage.vue'
import YouTubeLiveBanner from '../components/YouTubeLiveBanner.vue'
import BreakingNews from '../components/BreakingNews.vue'
import LatestArticles from '../components/LatestArticles.vue'

// ==========================================
// LANGUAGE
// ==========================================

const lang = ref('km')

try {
  if (
    localStorage.getItem('cmm-news-language') === 'en'
  ) {
    lang.value = 'en'
  }
} catch {
  // Storage may be unavailable.
}

watch(lang, value => {
  try {
    localStorage.setItem(
      'cmm-news-language',
      value
    )
  } catch {
    // Optional preference.
  }
})

const isKhmer = computed(
  () => lang.value === 'km'
)

// ==========================================
// ARTICLE STATE
// ==========================================

const selectedArticle = ref(null)
const articleDialog = ref(null)
const brokenImages = ref(new Set())

// ==========================================
// SAFE URL
// ==========================================

function safeUrl(value) {
  try {
    const url = new URL(value)

    return ['http:', 'https:'].includes(
      url.protocol
    ) &&
      !url.username &&
      !url.password
      ? url.href
      : ''

  } catch {
    return ''
  }
}

// ==========================================
// ARTICLE CONTENT
// ==========================================

const articleTitle = computed(() => {
  const article = selectedArticle.value

  if (!article) return ''

  return isKhmer.value
    ? article.titleKm || article.title
    : article.title
})

const articleSummary = computed(() => {
  const article = selectedArticle.value

  if (!article) return ''

  return isKhmer.value
    ? article.summaryKm || article.summaryEn
    : article.summaryEn
})

const articleReason = computed(() => {
  const article = selectedArticle.value

  if (!article) return ''

  return isKhmer.value
    ? article.reasonKm || article.reasonEn
    : article.reasonEn
})

const articleImage = computed(() =>
  safeUrl(selectedArticle.value?.image)
)

const articleLink = computed(() =>
  safeUrl(selectedArticle.value?.link)
)

// ==========================================
// DATE FORMATTING
// ==========================================

function formatDate(value) {
  if (
    !value ||
    !Number.isFinite(
      new Date(value).getTime()
    )
  ) {
    return isKhmer.value
      ? 'មិនមានកាលបរិច្ឆេទ'
      : 'Date unavailable'
  }

  return new Intl.DateTimeFormat(
    isKhmer.value ? 'km-KH' : 'en-GB',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
    }
  ).format(new Date(value))
}

// ==========================================
// MARKET SENTIMENT
// ==========================================

function sentimentClass(value) {
  if (value === 'bullish') {
    return 'text-green-600 dark:text-green-400'
  }

  if (value === 'bearish') {
    return 'text-red-500'
  }

  return 'text-(--muted-color)'
}

function sentimentLabel(value) {
  const labels = {
    bullish: '↑ Bullish',
    bearish: '↓ Bearish',
    neutral: 'Neutral',
    uncertain: 'Uncertain',
  }

  return labels[value] || 'Uncertain'
}

// ==========================================
// ARTICLE DIALOG
// ==========================================

async function openArticle(article) {
  if (!article) return

  selectedArticle.value = article

  await nextTick()

  if (
    articleDialog.value &&
    !articleDialog.value.open
  ) {
    articleDialog.value.showModal()
    articleDialog.value.scrollTop = 0
  }
}

function closeArticle() {
  articleDialog.value?.close()
}

function closeOnBackdrop(event) {
  const dialog = articleDialog.value

  if (
    !dialog ||
    event.target !== dialog
  ) {
    return
  }

  const rect = dialog.getBoundingClientRect()

  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  ) {
    closeArticle()
  }
}
</script>

<template>
  <YouTubeLiveBanner />

  <main
    class="min-h-screen bg-(--page-bg)
      px-3 py-6 text-(--text-color)
      transition-colors duration-300
      sm:px-6 sm:py-10"
  >

    <!-- ================================== -->
    <!-- NEWS PAGE -->
    <!-- ================================== -->

    <div
      class="mx-auto min-w-0 max-w-7xl"
      :class="{ 'khmer-news': isKhmer }"
      :lang="isKhmer ? 'km' : 'en'"
    >

      <!-- Page header -->

      <header
        class="mb-6 flex flex-wrap
          items-start justify-between
          gap-4 sm:mb-8"
      >

        <div class="min-w-0">

          <h1
            class="news-page-title
              text-2xl font-bold sm:text-4xl"
          >
            News
          </h1>

          <p
            class="mt-2 text-sm leading-relaxed
              text-(--muted-color)"
          >
            {{
              isKhmer
                ? 'ព័ត៌មានពិភពលោក និងការវិភាគទីផ្សារហិរញ្ញវត្ថុ'
                : 'Global News & Market Intelligence'
            }}
          </p>

        </div>

        <!-- Language switch -->

        <div
          class="flex shrink-0 gap-1
            rounded-xl border border-(--border-color)
            bg-(--surface-bg) p-1"
          :aria-label="isKhmer ? 'ភាសាព័ត៌មាន' : 'News language'"
        >

          <button
            v-for="option in [
              { value: 'km', label: 'ខ្មែរ' },
              { value: 'en', label: 'EN' },
            ]"
            :key="option.value"
            type="button"
            :aria-pressed="lang === option.value"
            class="rounded-lg px-3 py-2
              text-sm font-semibold
              focus-visible:outline-2
              focus-visible:outline-indigo-500"
            :class="[
              lang === option.value
                ? 'bg-indigo-600 text-white'
                : 'text-(--text-color) hover:bg-(--hover-bg)',

              option.value === 'km'
                ? 'khmer-language-button'
                : '',
            ]"
            @click="lang = option.value"
          >
            {{ option.label }}
          </button>

        </div>

      </header>

      <!-- ================================== -->
      <!-- NEWS SECTIONS -->
      <!-- ================================== -->

      <div class="space-y-6">

        <!-- Breaking News -->

        <BreakingNews
          :lang="lang"
          @select="openArticle"
        />

        <!-- Latest Articles -->

        <LatestArticles
          :lang="lang"
          @select="openArticle"
        />

      </div>

    </div>

    <!-- ================================== -->
    <!-- ARTICLE DETAILS DIALOG -->
    <!-- ================================== -->

    <dialog
      ref="articleDialog"
      aria-labelledby="article-title"
      :class="{ 'khmer-article-dialog': isKhmer }"
      class="fixed inset-0 m-auto
        max-h-[85dvh] w-[calc(100%_-_2rem)]
        max-w-3xl overflow-y-auto
        rounded-2xl border border-(--border-color)
        bg-(--surface-bg) p-0
        text-(--text-color) shadow-2xl
        backdrop:bg-black/80"
      @click="closeOnBackdrop"
      @close="selectedArticle = null"
    >

      <div
        v-if="selectedArticle"
        :lang="isKhmer ? 'km' : 'en'"
      >

        <!-- Dialog header -->

        <div
          class="sticky top-0 z-10 flex
            items-center justify-between gap-3
            border-b border-(--border-color)
            bg-(--surface-bg) p-4 sm:px-6"
        >

          <span class="font-semibold text-indigo-500">
            {{
              isKhmer
                ? 'សេចក្តីសង្ខេបព័ត៌មាន'
                : 'Article Summary'
            }}
          </span>

          <button
            type="button"
            autofocus
            class="rounded-lg bg-(--input-bg)
              px-3 py-2 text-sm font-medium
              hover:bg-(--hover-bg)"
            @click="closeArticle"
          >
            {{
              isKhmer
                ? 'បិទ'
                : 'Close'
            }}
            ✕
          </button>

        </div>

        <!-- Article content -->

        <div class="space-y-4 p-4 sm:p-8">

          <!-- Publisher and publication date -->

          <p class="text-sm text-(--muted-color)">
            {{ selectedArticle.source }}
            ·
            {{ formatDate(selectedArticle.publishedAt) }}
          </p>

          <!-- Article headline -->

          <h2
            id="article-title"
            class="article-headline text-xl
              font-bold leading-relaxed
              [overflow-wrap:anywhere]
              sm:text-3xl"
          >
            {{ articleTitle }}
          </h2>

          <!-- Article image -->

          <LoadingImage
            v-if="articleImage && !brokenImages.has(articleImage)"
            :key="articleImage"
            :src="articleImage"
            alt=""
            aspect-ratio="16 / 9"
            loading="eager"
            class="rounded-xl"
            @error="brokenImages.add(articleImage)"
          />

          <!-- Article summary -->

          <p
            v-if="articleSummary"
            class="article-summary
              whitespace-pre-line break-words
              leading-8"
          >
            {{ articleSummary }}
          </p>

          <!-- ================================== -->
          <!-- MARKET IMPACT -->
          <!-- ================================== -->

          <section
            v-if="selectedArticle.affectedAssets?.length || articleReason"
            class="space-y-3 rounded-xl
              border border-(--border-color) p-4"
          >

            <h3 class="font-bold">
              {{
                isKhmer
                  ? 'ការវិភាគផលប៉ះពាល់លើទីផ្សារ'
                  : 'Potential Market Impact'
              }}
            </h3>

            <!-- Affected assets -->

            <div class="flex flex-wrap gap-2">

              <span
                v-for="asset in selectedArticle.affectedAssets || []"
                :key="asset.symbol"
                class="rounded-md bg-(--input-bg)
                  px-2 py-1 text-sm font-semibold"
                :class="sentimentClass(asset.sentiment)"
              >
                {{ asset.symbol }}
                {{ sentimentLabel(asset.sentiment) }}
              </span>

            </div>

            <!-- Market impact explanation -->

            <p
              v-if="articleReason"
              class="article-reason
                whitespace-pre-line break-words
                text-sm leading-7"
            >
              {{ articleReason }}
            </p>

            <!-- Analysis disclaimer -->

            <p class="text-xs text-(--muted-color)">
              {{
                isKhmer
                  ? 'ការវិភាគដោយ AI គឺជាការប៉ាន់ស្មាន មិនមែនជាសញ្ញាជួញដូរដែលបានបញ្ជាក់ទេ។'
                  : 'AI analysis is an estimate, not a confirmed trading signal.'
              }}
            </p>

          </section>

          <!-- Original source -->

          <a
            v-if="articleLink"
            :href="articleLink"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-2
              text-sm font-semibold
              text-indigo-500 underline"
          >
            {{
              isKhmer
                ? 'អានព័ត៌មានពីប្រភពដើម'
                : 'Read source article'
            }}
            ↗
          </a>

        </div>

      </div>

    </dialog>

  </main>
</template>

<style scoped>
/* ==========================================
   KHMER FONT
========================================== */

.khmer-news,
.khmer-article-dialog,
.khmer-language-button {
  font-family: 'Kantumruy Pro', sans-serif;
  letter-spacing: normal;
}

/* ==========================================
   PAGE HEADER
========================================== */

.news-page-title {
  font-weight: 700;
  letter-spacing: -0.025em;
}

/* ==========================================
   KHMER TYPOGRAPHY
========================================== */

.khmer-news {
  line-height: 1.8;
}

.khmer-news header p {
  font-weight: 400;
  line-height: 1.9;
}

.khmer-language-button {
  font-weight: 600;
}

/* ==========================================
   ARTICLE DIALOG
========================================== */

.khmer-article-dialog {
  line-height: 1.9;
}

.khmer-article-dialog .article-headline {
  font-weight: 700;
  line-height: 1.7;
  letter-spacing: normal;
}

.khmer-article-dialog .article-summary {
  font-size: 16px;
  font-weight: 400;
  line-height: 2;
}

.khmer-article-dialog .article-reason {
  font-size: 15px;
  font-weight: 400;
  line-height: 1.9;
}

.khmer-article-dialog button,
.khmer-article-dialog a {
  font-family: inherit;
}

/* ==========================================
   MOBILE TYPOGRAPHY
========================================== */

@media (max-width: 640px) {
  .khmer-article-dialog .article-headline {
    font-size: 20px;
    line-height: 1.7;
  }

  .khmer-article-dialog .article-summary {
    font-size: 15px;
    line-height: 1.9;
  }

  .khmer-article-dialog .article-reason {
    font-size: 14px;
    line-height: 1.9;
  }
}
</style>