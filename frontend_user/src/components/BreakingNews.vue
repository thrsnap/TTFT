
<script setup>
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
} from 'vue'

import {
  getBreakingNews,
} from '../api/aiNews.js'

const props = defineProps({
  lang: {
    type: String,
    default: 'km',
  },
})

const emit = defineEmits(['select'])

const news = ref([])
const loading = ref(true)
const refreshing = ref(false)
const error = ref('')
const activeCategory = ref('all')
const brokenImages = ref(new Set())

// Initially display only three articles.
const INITIAL_LIMIT = 3
const expanded = ref(false)

const isKhmer = computed(
  () => props.lang === 'km'
)

let timer = null
let pending = false
let disposed = false

// ==========================================
// NEWS CATEGORIES
// ==========================================

const categories = [
  {
    id: 'all',
    en: 'All',
    km: 'ទាំងអស់',
  },
  {
    id: 'gold',
    en: 'Gold',
    km: 'មាស',
  },
  {
    id: 'forex',
    en: 'Forex',
    km: 'រូបិយប័ណ្ណ',
  },
  {
    id: 'crypto',
    en: 'Crypto',
    km: 'គ្រីបតូ',
  },
  {
    id: 'economy',
    en: 'Economy',
    km: 'សេដ្ឋកិច្ច',
  },
  {
    id: 'world',
    en: 'World',
    km: 'ពិភពលោក',
  },
]

// ==========================================
// NORMALIZE CATEGORY
// ==========================================

function normalizeCategory(category) {
  const supported = [
    'gold',
    'forex',
    'crypto',
    'economy',
  ]

  return supported.includes(category)
    ? category
    : 'world'
}

// ==========================================
// FILTER NEWS
// ==========================================

const filteredNews = computed(() => {
  if (activeCategory.value === 'all') {
    return news.value
  }

  return news.value.filter(
    article =>
      normalizeCategory(article.category) ===
      activeCategory.value
  )
})

// ==========================================
// READ MORE / SHOW LESS
// ==========================================

const visibleNews = computed(() => {
  if (expanded.value) {
    return filteredNews.value
  }

  return filteredNews.value.slice(
    0,
    INITIAL_LIMIT
  )
})

const remainingCount = computed(() => {
  return Math.max(
    0,
    filteredNews.value.length - INITIAL_LIMIT
  )
})

const canExpand = computed(() => {
  return filteredNews.value.length >
    INITIAL_LIMIT
})

function toggleReadMore() {
  expanded.value = !expanded.value
}

function selectCategory(category) {
  activeCategory.value = category

  // Reset to three articles.
  expanded.value = false
}

// ==========================================
// CATEGORY COUNTS
// ==========================================

const categoryCounts = computed(() => {
  const counts = {
    all: news.value.length,
    gold: 0,
    forex: 0,
    crypto: 0,
    economy: 0,
    world: 0,
  }

  for (const article of news.value) {
    const category = normalizeCategory(
      article.category
    )

    counts[category]++
  }

  return counts
})

function categoryLabel(category) {
  const normalized = normalizeCategory(category)

  const item = categories.find(
    entry => entry.id === normalized
  )

  return isKhmer.value
    ? item?.km || 'ពិភពលោក'
    : item?.en || 'World'
}

function categoryClass(category) {
  const styles = {
    gold:
      'bg-amber-500/10 text-amber-600 dark:text-amber-400',

    forex:
      'bg-blue-500/10 text-blue-600 dark:text-blue-400',

    crypto:
      'bg-orange-500/10 text-orange-600 dark:text-orange-400',

    economy:
      'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',

    world:
      'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  }

  return styles[normalizeCategory(category)] ||
    'bg-gray-500/10 text-gray-500'
}

// ==========================================
// LOAD BREAKING NEWS
// ==========================================

async function loadNews() {
  if (pending || disposed) return

  pending = true
  refreshing.value = true
  error.value = ''

  try {
    const data = await getBreakingNews({
      category: 'all',
      limit: 20,
    })

    if (disposed) return

    if (data?.success === false) {
      throw new Error(
        data.message || 'Unable to load news'
      )
    }

    const articles = Array.isArray(data?.news)
      ? data.news
      : []

    news.value = articles
      .filter(article => article?._id)
      .sort(
        (a, b) =>
          new Date(b.publishedAt) -
          new Date(a.publishedAt)
      )
      .slice(0, 20)

    brokenImages.value = new Set()

    if (!canExpand.value) {
      expanded.value = false
    }

  } catch (err) {
    if (!disposed) {
      error.value =
        err.message || 'Unable to load news'
    }

  } finally {
    pending = false

    if (!disposed) {
      loading.value = false
      refreshing.value = false
    }
  }
}

// ==========================================
// IMAGE HANDLING
// ==========================================

function hasImage(article) {
  return Boolean(
    article.image &&
    !brokenImages.value.has(article._id)
  )
}

function handleImageError(articleId) {
  brokenImages.value.add(articleId)
}

// ==========================================
// TIME FORMATTING
// ==========================================

function formatTime(value) {
  if (!value) return ''

  const timestamp = new Date(value).getTime()

  if (!Number.isFinite(timestamp)) {
    return ''
  }

  const minutes = Math.max(
    0,
    Math.floor(
      (Date.now() - timestamp) / 60000
    )
  )

  if (minutes < 1) {
    return isKhmer.value
      ? 'អម្បាញ់មិញ'
      : 'Just now'
  }

  if (minutes < 60) {
    return isKhmer.value
      ? `${minutes} នាទីមុន`
      : `${minutes} min ago`
  }

  const hours = Math.floor(minutes / 60)

  if (hours < 24) {
    return isKhmer.value
      ? `${hours} ម៉ោងមុន`
      : `${hours}h ago`
  }

  const days = Math.floor(hours / 24)

  return isKhmer.value
    ? `${days} ថ្ងៃមុន`
    : `${days}d ago`
}

// ==========================================
// MARKET SENTIMENT
// ==========================================

function sentimentClass(sentiment) {
  if (sentiment === 'bullish') {
    return 'bg-green-500/10 text-green-600 dark:text-green-400'
  }

  if (sentiment === 'bearish') {
    return 'bg-red-500/10 text-red-600 dark:text-red-400'
  }

  if (sentiment === 'neutral') {
    return 'bg-gray-500/10 text-gray-500'
  }

  return 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
}

function sentimentLabel(sentiment) {
  if (sentiment === 'bullish') {
    return '↑ Bullish'
  }

  if (sentiment === 'bearish') {
    return '↓ Bearish'
  }

  if (sentiment === 'neutral') {
    return 'Neutral'
  }

  return 'Uncertain'
}

function getAffectedAssets(article) {
  return Array.isArray(article.affectedAssets)
    ? article.affectedAssets.filter(
        asset => asset?.symbol
      )
    : []
}

function getImpactLabel(impact) {
  const labels = {
    high: isKhmer.value
      ? 'ផលប៉ះពាល់ខ្ពស់'
      : 'High impact',

    medium: isKhmer.value
      ? 'ផលប៉ះពាល់មធ្យម'
      : 'Medium impact',

    low: isKhmer.value
      ? 'ផលប៉ះពាល់ទាប'
      : 'Low impact',

    none: isKhmer.value
      ? 'គ្មានផលប៉ះពាល់'
      : 'No impact',
  }

  return labels[impact] || labels.none
}

// ==========================================
// AUTOMATIC REFRESH
// ==========================================

onMounted(() => {
  loadNews()

  timer = setInterval(
    loadNews,
    5 * 60 * 1000
  )
})

onUnmounted(() => {
  disposed = true

  if (timer) {
    clearInterval(timer)
  }
})
</script>

<template>
  <section :class="{ 'khmer-news': isKhmer }"
    class="rounded-2xl border border-gray-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900 sm:p-5"
  >
    <!-- ================================== -->
    <!-- HEADER -->
    <!-- ================================== -->

    <div class="mb-4 flex items-center gap-3">

      <span class="relative flex h-3 w-3 shrink-0">

        <span
          class="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75"
        />

        <span
          class="relative inline-flex h-3 w-3 rounded-full bg-red-500"
        />

      </span>

      <h2 class="text-xl font-bold">
        {{
          isKhmer
            ? 'ព័ត៌មានទាន់ហេតុការណ៍'
            : 'Breaking News'
        }}
      </h2>

      <span
        class="rounded-full bg-red-500/10 px-2 py-1 text-xs font-semibold text-red-500"
      >
        {{ news.length }}
      </span>

      <button
        type="button"
        class="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-zinc-800"
        :disabled="refreshing"
        :aria-label="isKhmer ? 'ធ្វើបច្ចុប្បន្នភាព' : 'Refresh news'"
        @click="loadNews"
      >
        <svg
          class="h-5 w-5"
          :class="{ 'animate-spin': refreshing }"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M20 7v5h-5" />
          <path d="M4 17v-5h5" />
          <path d="M6.1 8a7 7 0 0 1 11.5-2L20 12" />
          <path d="M4 12l2.4 6A7 7 0 0 0 18 16" />
        </svg>
      </button>

    </div>

    <!-- AI analysis notice -->

    <p class="mb-4 text-xs leading-relaxed text-gray-500">
      {{
        isKhmer
          ? 'ការវិភាគដោយ AI មិនមែនជាការផ្ទៀងផ្ទាត់ព័ត៌មានដោយឯករាជ្យ ឬការធានាអំពីទិសដៅតម្លៃទេ។'
          : 'AI-generated market analysis. Not independently verified or a guaranteed price prediction.'
      }}
    </p>

    <!-- ================================== -->
    <!-- CATEGORY TABS -->
    <!-- ================================== -->

    <div class="mb-4 flex gap-2 overflow-x-auto pb-2">

      <button
        v-for="category in categories"
        :key="category.id"
        type="button"
        :aria-pressed="activeCategory === category.id"
        :class="
          activeCategory === category.id
            ? 'border-blue-600 bg-blue-600 text-white'
            : 'border-gray-200 text-gray-600 hover:bg-gray-100 dark:border-zinc-700 dark:text-gray-400 dark:hover:bg-zinc-800'
        "
        class="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition"
        @click="selectCategory(category.id)"
      >
        {{
          isKhmer
            ? category.km
            : category.en
        }}

        <span
          v-if="categoryCounts[category.id]"
          class="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]"
        >
          {{ categoryCounts[category.id] }}
        </span>

      </button>

    </div>

    <!-- ================================== -->
    <!-- LOADING SKELETON -->
    <!-- ================================== -->

    <div v-if="loading" class="space-y-4">

      <div
        v-for="i in INITIAL_LIMIT"
        :key="i"
        class="flex animate-pulse gap-3 sm:gap-4"
      >

        <div
          class="h-[72px] w-24 shrink-0 rounded-xl bg-gray-200 dark:bg-zinc-800 sm:h-24 sm:w-32"
        />

        <div class="flex-1 space-y-3">

          <div
            class="h-3 w-1/3 rounded bg-gray-200 dark:bg-zinc-800"
          />

          <div
            class="h-4 rounded bg-gray-200 dark:bg-zinc-800"
          />

          <div
            class="h-3 w-2/3 rounded bg-gray-200 dark:bg-zinc-800"
          />

        </div>

      </div>

    </div>

    <!-- ================================== -->
    <!-- ERROR -->
    <!-- ================================== -->

    <div
      v-else-if="error && !news.length"
      class="py-8 text-center"
    >

      <p class="text-sm text-red-500">
        {{ error }}
      </p>

      <button
        type="button"
        class="mt-3 rounded-lg bg-blue-500/10 px-4 py-2 text-sm text-blue-500"
        @click="loadNews"
      >
        {{
          isKhmer
            ? 'ព្យាយាមម្ដងទៀត'
            : 'Retry'
        }}
      </button>

    </div>

    <!-- ================================== -->
    <!-- EMPTY STATE -->
    <!-- ================================== -->

    <div
      v-else-if="!filteredNews.length"
      class="py-12 text-center text-sm text-gray-500"
    >

      <svg
        class="mx-auto mb-3 h-10 w-10 opacity-50"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
      >
        <rect x="4" y="3" width="16" height="18" rx="2" />

        <path d="M8 7h8M8 11h8M8 15h5" />
      </svg>

      {{
        isKhmer
          ? 'មិនទាន់មានព័ត៌មានដែលមានផលប៉ះពាល់ខ្ពស់ក្នុងប្រភេទនេះទេ។'
          : 'No qualifying high-impact news in this category.'
      }}

    </div>

    <!-- ================================== -->
    <!-- BREAKING NEWS LIST -->
    <!-- ================================== -->

    <div
      v-else
      class="divide-y divide-gray-200 dark:divide-zinc-700"
    >

      <button
        v-for="article in visibleNews"
        :key="article._id"
        type="button"
        class="group flex w-full items-start gap-3 py-4 text-left sm:gap-4"
        @click="emit('select', article)"
      >

        <!-- Thumbnail -->

        <div
          class="flex h-[72px] w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-100 dark:bg-zinc-800 sm:h-24 sm:w-32"
        >

          <img
            v-if="hasImage(article)"
            :src="article.image"
            :alt="isKhmer ? article.titleKm || article.title : article.title"
            loading="lazy"
            class="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            @error="handleImageError(article._id)"
          />

          <div
            v-else
            class="flex flex-col items-center justify-center gap-1 text-gray-400"
          >

            <svg
              class="h-6 w-6 opacity-70"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            >

              <rect x="3" y="3" width="18" height="18" rx="2" />

              <circle cx="8.5" cy="8.5" r="1.5" />

              <path d="m21 15-5-5L5 21" />

            </svg>

            <span class="text-[10px]">
              CMM-FT
            </span>

          </div>

        </div>

        <!-- Article information -->

        <div class="min-w-0 flex-1">

          <!-- Category and time -->

          <div class="flex flex-wrap items-center gap-2">

            <span
              :class="categoryClass(article.category)"
              class="rounded-md px-2 py-1 text-[10px] font-semibold"
            >
              {{ categoryLabel(article.category) }}
            </span>

            <span class="text-[11px] text-gray-500">
              {{ formatTime(article.publishedAt) }}
            </span>

          </div>

          <!-- Headline -->

          <h3
            class="mt-2 line-clamp-3 text-sm font-semibold leading-relaxed transition group-hover:text-blue-500 sm:text-base"
          >
            {{
              isKhmer
                ? article.titleKm || article.title
                : article.title
            }}
          </h3>

          <!-- Affected assets -->

          <div
            v-if="getAffectedAssets(article).length"
            class="mt-2 flex flex-wrap gap-1.5"
          >

            <span
              v-for="asset in getAffectedAssets(article)"
              :key="asset.symbol"
              :class="sentimentClass(asset.sentiment)"
              class="rounded-md px-2 py-1 text-[10px] font-semibold sm:text-xs"
            >

              {{ asset.symbol }}
              {{ sentimentLabel(asset.sentiment) }}

            </span>

          </div>

          <!-- Impact and publisher -->

          <div
            class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]"
          >

            <span class="font-semibold text-red-500">
              {{ getImpactLabel(article.impactLevel) }}
            </span>

            <span class="text-gray-400">
              ·
            </span>

            <span class="text-gray-500">
              {{ article.source }}
            </span>

            <span
              v-if="article.verified !== true"
              class="text-gray-500"
            >
              · {{
                isKhmer
                  ? 'ការវិភាគ AI'
                  : 'AI assessment'
              }}
            </span>

          </div>

        </div>

      </button>

    </div>

    <!-- ================================== -->
    <!-- READ MORE / SHOW LESS BUTTON -->
    <!-- ================================== -->

    <div
      v-if="!loading && canExpand"
      class="mt-3 border-t border-gray-200 pt-4 dark:border-zinc-700"
    >

      <button
        type="button"
        :aria-expanded="expanded"
        class="group flex w-full items-center justify-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-sm font-semibold text-blue-600 transition hover:bg-blue-500/10 dark:text-blue-400"
        @click="toggleReadMore"
      >

        <span>
          {{
            expanded
              ? isKhmer
                ? 'បង្ហាញតិចជាងមុន'
                : 'Show Less'
              : isKhmer
                ? `អានបន្ថែម (${remainingCount})`
                : `Read More (${remainingCount})`
          }}
        </span>

        <svg
          class="h-4 w-4 transition-transform duration-300"
          :class="{ 'rotate-180': expanded }"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>

      </button>

    </div>

    <!-- ================================== -->
    <!-- FOOTER -->
    <!-- ================================== -->

    <div
      v-if="!loading && news.length"
      class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-4 text-xs text-gray-500 dark:border-zinc-700"
    >

      <span>
        {{
          isKhmer
            ? `បង្ហាញ ${visibleNews.length} នៃ ${filteredNews.length} ព័ត៌មាន`
            : `Showing ${visibleNews.length} of ${filteredNews.length} articles`
        }}
      </span>

      <span class="flex items-center gap-1.5">

        <span
          class="h-1.5 w-1.5 rounded-full"
          :class="error ? 'bg-amber-500' : 'bg-green-500'"
        />

        {{
          isKhmer
            ? 'ធ្វើបច្ចុប្បន្នភាពរៀងរាល់ ៥ នាទី'
            : 'Refreshes every 5 minutes'
        }}

      </span>

    </div>

    <!-- Refresh error -->

    <p
      v-if="error && news.length"
      class="mt-3 text-xs text-amber-500"
    >
      {{
        isKhmer
          ? 'មិនអាចធ្វើបច្ចុប្បន្នភាពព័ត៌មានបានទេ។'
          : 'Unable to refresh. Showing previously loaded news.'
      }}
    </p>

  </section>
</template>
