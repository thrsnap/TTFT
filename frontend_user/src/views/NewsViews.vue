<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import impactnews from '../components/impactnew.vue'
import LoadingImage from '../components/LoadingImage.vue'
import YouTubeLiveBanner from '../components/YouTubeLiveBanner.vue'
import BreakingNews from '../components/BreakingNews.vue'
import LatestArticles from '../components/LatestArticles.vue'

const lang = ref('km')
try {
  if (localStorage.getItem('cmm-news-language') === 'en') lang.value = 'en'
} catch { /* Storage may be unavailable. */ }

watch(lang, value => {
  try { localStorage.setItem('cmm-news-language', value) } catch { /* Optional preference. */ }
})

const isKhmer = computed(() => lang.value === 'km')
const selectedArticle = ref(null)
const articleDialog = ref(null)
const brokenImages = ref(new Set())

function safeUrl(value) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch { return '' }
}

const articleTitle = computed(() => {
  const article = selectedArticle.value
  return article ? (isKhmer.value ? article.titleKm || article.title : article.title) : ''
})
const articleSummary = computed(() => {
  const article = selectedArticle.value
  return article ? (isKhmer.value ? article.summaryKm || article.summaryEn : article.summaryEn) : ''
})
const articleReason = computed(() => {
  const article = selectedArticle.value
  return article ? (isKhmer.value ? article.reasonKm || article.reasonEn : article.reasonEn) : ''
})
const articleImage = computed(() => safeUrl(selectedArticle.value?.image))
const articleLink = computed(() => safeUrl(selectedArticle.value?.link))

function formatDate(value) {
  if (!value || !Number.isFinite(new Date(value).getTime())) return isKhmer.value ? 'មិនមានកាលបរិច្ឆេទ' : 'Date unavailable'
  return new Intl.DateTimeFormat(isKhmer.value ? 'km-KH' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(value))
}

function sentimentClass(value) {
  return value === 'bullish' ? 'text-green-600 dark:text-green-400' : value === 'bearish' ? 'text-red-500' : 'text-(--muted-color)'
}
function sentimentLabel(value) {
  return ({ bullish: '↑ Bullish', bearish: '↓ Bearish', neutral: 'Neutral', uncertain: 'Uncertain' })[value] || 'Uncertain'
}

async function openArticle(article) {
  if (!article) return
  selectedArticle.value = article
  await nextTick()
  if (articleDialog.value && !articleDialog.value.open) {
    articleDialog.value.showModal()
    articleDialog.value.scrollTop = 0
  }
}
function closeArticle() { articleDialog.value?.close() }
function closeOnBackdrop(event) {
  const dialog = articleDialog.value
  if (!dialog || event.target !== dialog) return
  const rect = dialog.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeArticle()
}
</script>

<template>
  <YouTubeLiveBanner />
  <main class="min-h-screen bg-(--page-bg) px-3 py-6 text-(--text-color) transition-colors duration-300 sm:px-6 sm:py-10">
    <div class="mx-auto min-w-0 max-w-7xl" :lang="isKhmer ? 'km' : 'en'">
      <header class="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8">
        <div class="min-w-0">
          <h1 class="text-2xl font-bold sm:text-4xl">CMM-FT NEWS</h1>
          <p class="mt-2 text-sm leading-relaxed text-(--muted-color)">
            {{ isKhmer ? 'ព័ត៌មានពិភពលោក និងការវិភាគទីផ្សារហិរញ្ញវត្ថុ' : 'Global News & Market Intelligence' }}
          </p>
        </div>
        <div class="flex shrink-0 gap-1 rounded-xl border border-(--border-color) bg-(--surface-bg) p-1" :aria-label="isKhmer ? 'ភាសាព័ត៌មាន' : 'News language'">
          <button v-for="option in [{ value: 'km', label: 'ខ្មែរ' }, { value: 'en', label: 'EN' }]" :key="option.value" type="button" :aria-pressed="lang === option.value" class="rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-indigo-500" :class="lang === option.value ? 'bg-indigo-600 text-white' : 'text-(--text-color) hover:bg-(--hover-bg)'" @click="lang = option.value">{{ option.label }}</button>
        </div>
      </header>

      <div class="space-y-6">
        <BreakingNews :lang="lang" @select="openArticle" />
        <LatestArticles :lang="lang" @select="openArticle" />
      </div>
    </div>

    <dialog ref="articleDialog" aria-labelledby="article-title" class="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-(--border-color) bg-(--surface-bg) p-0 text-(--text-color) shadow-2xl backdrop:bg-black/80" @click="closeOnBackdrop" @close="selectedArticle = null">
      <div v-if="selectedArticle" :lang="isKhmer ? 'km' : 'en'">
        <div class="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-(--border-color) bg-(--surface-bg) p-4 sm:px-6">
          <span class="font-semibold text-indigo-500">{{ isKhmer ? 'សេចក្តីសង្ខេបព័ត៌មាន' : 'Article Summary' }}</span>
          <button type="button" autofocus class="rounded-lg bg-(--input-bg) px-3 py-2 text-sm font-medium hover:bg-(--hover-bg)" @click="closeArticle">{{ isKhmer ? 'បិទ' : 'Close' }} ✕</button>
        </div>
        <div class="space-y-4 p-4 sm:p-8">
          <p class="text-sm text-(--muted-color)">{{ selectedArticle.source }} · {{ formatDate(selectedArticle.publishedAt) }}</p>
          <h2 id="article-title" class="text-xl font-bold leading-relaxed [overflow-wrap:anywhere] sm:text-3xl">{{ articleTitle }}</h2>
          <LoadingImage v-if="articleImage && !brokenImages.has(articleImage)" :key="articleImage" :src="articleImage" alt="" aspect-ratio="16 / 9" loading="eager" class="rounded-xl" @error="brokenImages.add(articleImage)" />
          <p v-if="articleSummary" class="whitespace-pre-line break-words leading-8">{{ articleSummary }}</p>
          <section v-if="selectedArticle.affectedAssets?.length || articleReason" class="space-y-3 rounded-xl border border-(--border-color) p-4">
            <h3 class="font-bold">{{ isKhmer ? 'ការវិភាគផលប៉ះពាល់លើទីផ្សារ' : 'Potential Market Impact' }}</h3>
            <div class="flex flex-wrap gap-2">
              <span v-for="asset in selectedArticle.affectedAssets || []" :key="asset.symbol" class="rounded-md bg-(--input-bg) px-2 py-1 text-sm font-semibold" :class="sentimentClass(asset.sentiment)">{{ asset.symbol }} {{ sentimentLabel(asset.sentiment) }}</span>
            </div>
            <p v-if="articleReason" class="whitespace-pre-line break-words text-sm leading-7">{{ articleReason }}</p>
            <p class="text-xs text-(--muted-color)">{{ isKhmer ? 'ការវិភាគដោយ AI គឺជាការប៉ាន់ស្មាន មិនមែនជាសញ្ញាជួញដូរដែលបានបញ្ជាក់ទេ។' : 'AI analysis is an estimate, not a confirmed trading signal.' }}</p>
          </section>
          <a v-if="articleLink" :href="articleLink" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-sm font-semibold text-indigo-500 underline">{{ isKhmer ? 'អានព័ត៌មានពីប្រភពដើម' : 'Read source article' }} ↗</a>
        </div>
      </div>
    </dialog>
    <impactnews />
  </main>
</template>
