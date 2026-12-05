
<script setup>
import {
  computed,
  ref,
  onMounted,
  onUnmounted,
} from 'vue'

import {
  getLatestArticles,
} from '../api/aiNews.js'

import NewsImage from './NewsImage.vue'

const props = defineProps({
  lang: {
    type: String,
    default: 'km',
  },
})

const emit = defineEmits(['select'])

const isKhmer = computed(
  () => props.lang === 'km'
)

// ==========================================
// COMPONENT STATE
// ==========================================

const articles = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const category = ref('all')
const page = ref(1)
const hasMore = ref(false)

let timer = null
let requestId = 0

// ==========================================
// NEWS CATEGORIES
// ==========================================

const categories = [
  {
    value: 'all',
    en: 'All',
    km: 'ទាំងអស់',
  },
  {
    value: 'world',
    en: 'World',
    km: 'ពិភពលោក',
  },
  {
    value: 'gold',
    en: 'Gold',
    km: 'មាស',
  },
  {
    value: 'forex',
    en: 'Forex',
    km: 'Forex',
  },
  {
    value: 'crypto',
    en: 'Crypto',
    km: 'គ្រីបតូ',
  },
  {
    value: 'technology',
    en: 'Technology',
    km: 'បច្ចេកវិទ្យា',
  },
  {
    value: 'geopolitics',
    en: 'Geopolitics',
    km: 'ភូមិសាស្ត្រនយោបាយ',
  },
  {
    value: 'economy',
    en: 'Economy',
    km: 'សេដ្ឋកិច្ច',
  },
  {
    value: 'cybersecurity',
    en: 'Cybersecurity',
    km: 'សន្តិសុខសាយប័រ',
  },
]

// ==========================================
// CATEGORY LABEL
// ==========================================

function categoryLabel(value) {
  const item = categories.find(
    item => item.value === value
  )

  return item
    ? isKhmer.value
      ? item.km
      : item.en
    : value
}

// ==========================================
// LOAD ARTICLES
// ==========================================

async function loadArticles({
  append = false,
  silent = false,
} = {}) {
  if (
    append &&
    (
      loading.value ||
      loadingMore.value
    )
  ) {
    return
  }

  const currentRequest = ++requestId

  const nextPage = append
    ? page.value + 1
    : 1

  error.value = ''

  loadingMore.value = append

  loading.value = !append && !silent

  try {
    const data = await getLatestArticles({
      category: category.value,
      page: nextPage,
      limit: 10,
    })

    if (currentRequest !== requestId) {
      return
    }

    if (data?.success === false) {
      throw new Error(
        data.message ||
        'Unable to load articles'
      )
    }

    const incoming = Array.isArray(
      data?.news
    )
      ? data.news
      : []

    if (append) {
      articles.value = [
        ...new Map(
          [
            ...articles.value,
            ...incoming,
          ].map(article => [
            article._id,
            article,
          ])
        ).values(),
      ]

    } else {
      articles.value = incoming
    }

    page.value = nextPage

    hasMore.value = Boolean(
      data?.pagination?.hasMore
    )

  } catch (err) {
    if (currentRequest === requestId) {
      error.value =
        err.message ||
        'Unable to load articles'
    }

  } finally {
    if (currentRequest === requestId) {
      loading.value = false
      loadingMore.value = false
    }
  }
}

// ==========================================
// SELECT CATEGORY
// ==========================================

function selectCategory(value) {
  if (category.value === value) {
    return
  }

  category.value = value

  articles.value = []

  page.value = 1

  hasMore.value = false

  loadArticles()
}

// ==========================================
// TIME FORMATTING
// ==========================================

function formatTime(value) {
  if (!value) return ''

  const timestamp = new Date(
    value
  ).getTime()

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

  const hours = Math.floor(
    minutes / 60
  )

  if (hours < 24) {
    return isKhmer.value
      ? `${hours} ម៉ោងមុន`
      : `${hours} hours ago`
  }

  const days = Math.floor(
    hours / 24
  )

  return isKhmer.value
    ? `${days} ថ្ងៃមុន`
    : `${days} days ago`
}

// ==========================================
// MARKET IMPACT STYLE
// ==========================================

function impactClass(level) {
  if (level === 'high') {
    return 'text-red-500'
  }

  if (level === 'medium') {
    return 'text-amber-500'
  }

  if (level === 'low') {
    return 'text-green-500'
  }

  return 'text-gray-500'
}

// ==========================================
// MARKET IMPACT LABEL
// ==========================================

function impactLabel(level) {
  const labels = {
    high: {
      en: 'High market impact',
      km: 'ផលប៉ះពាល់ខ្ពស់',
    },

    medium: {
      en: 'Medium market impact',
      km: 'ផលប៉ះពាល់មធ្យម',
    },

    low: {
      en: 'Low market impact',
      km: 'ផលប៉ះពាល់ទាប',
    },

    none: {
      en: 'No significant market impact',
      km: 'មិនមានផលប៉ះពាល់សំខាន់',
    },
  }

  const label =
    labels[level] || labels.none

  return isKhmer.value
    ? label.km
    : label.en
}

// ==========================================
// AUTOMATIC REFRESH
// ==========================================

onMounted(() => {
  loadArticles()

  timer = setInterval(() => {
    if (
      page.value === 1 &&
      !loading.value &&
      !loadingMore.value
    ) {
      loadArticles({
        silent: true,
      })
    }
  }, 15 * 60 * 1000)
})

onUnmounted(() => {
  requestId++

  clearInterval(timer)
})
</script>

<template>
  <section
    :class="{ 'khmer-news': isKhmer }"
    class="rounded-2xl border border-gray-200
           bg-white p-4 dark:border-zinc-700
           dark:bg-zinc-900 sm:p-5"
  >

    <!-- ================================== -->
    <!-- HEADER -->
    <!-- ================================== -->

    <div
      class="mb-4 flex items-center
             justify-between"
    >

      <h2 class="text-xl font-bold">
        {{
          isKhmer
            ? 'អត្ថបទព័ត៌មានថ្មីៗ'
            : 'Latest Articles'
        }}
      </h2>

      <button
        type="button"
        :aria-label="
          isKhmer
            ? 'ធ្វើបច្ចុប្បន្នភាពព័ត៌មាន'
            : 'Refresh articles'
        "
        class="text-xl text-gray-500"
        @click="loadArticles()"
      >
        ↻
      </button>

    </div>

    <!-- ================================== -->
    <!-- CATEGORY FILTERS -->
    <!-- ================================== -->

    <div
      class="mb-4 flex gap-2
             overflow-x-auto pb-2"
    >

      <button
        v-for="item in categories"
        :key="item.value"
        type="button"
        class="shrink-0 rounded-lg
               px-3 py-2 text-sm
               transition-colors"
        :class="
          category === item.value
            ? 'bg-blue-600 text-white'
            : 'bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-300'
        "
        :aria-pressed="
          category === item.value
        "
        @click="selectCategory(item.value)"
      >
        {{
          isKhmer
            ? item.km
            : item.en
        }}
      </button>

    </div>

    <!-- ================================== -->
    <!-- LOADING SKELETON -->
    <!-- ================================== -->

    <div
      v-if="loading"
      class="space-y-4"
    >

      <div
        v-for="i in 5"
        :key="i"
        class="flex animate-pulse gap-4"
      >

        <div
          class="h-24 w-32 shrink-0
                 rounded-xl bg-gray-200
                 dark:bg-zinc-800"
        />

        <div class="flex-1 space-y-3">

          <div
            class="h-3 w-1/3 rounded
                   bg-gray-200 dark:bg-zinc-800"
          />

          <div
            class="h-4 rounded
                   bg-gray-200 dark:bg-zinc-800"
          />

          <div
            class="h-3 w-2/3 rounded
                   bg-gray-200 dark:bg-zinc-800"
          />

        </div>

      </div>

    </div>

    <!-- ================================== -->
    <!-- ERROR -->
    <!-- ================================== -->

    <div
      v-else-if="error && !articles.length"
      class="py-8 text-center"
    >

      <p class="text-sm text-red-500">
        {{ error }}
      </p>

      <button
        type="button"
        class="mt-3 text-sm text-blue-500"
        @click="loadArticles()"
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
      v-else-if="!articles.length"
      class="py-10 text-center
             text-sm text-gray-500"
    >
      {{
        isKhmer
          ? 'មិនទាន់មានអត្ថបទព័ត៌មានថ្មីៗទេ។'
          : 'No articles available.'
      }}
    </div>

    <!-- ================================== -->
    <!-- ARTICLE LIST -->
    <!-- ================================== -->

    <div
      v-else
      class="divide-y divide-gray-200
             dark:divide-zinc-700"
    >

      <button
        v-for="article in articles"
        :key="article._id"
        type="button"
        class="flex min-h-32 w-full
               items-start gap-4
               py-4 text-left"
        @click="emit('select', article)"
      >

        <!-- ================================== -->
        <!-- ORIGINAL PUBLISHER IMAGE -->
        <!-- ================================== -->

        <div
          class="flex h-24 w-32 shrink-0
                 items-center justify-center
                 overflow-hidden rounded-xl
                 bg-gray-100
                 dark:bg-zinc-800"
        >

          <NewsImage
            :src="article.image"
            :category="article.category"
            :alt="
              isKhmer
                ? article.titleKm || article.title
                : article.title
            "
            loading="lazy"
          />

        </div>

        <!-- ================================== -->
        <!-- ARTICLE INFORMATION -->
        <!-- ================================== -->

        <div class="min-w-0 flex-1">

          <!-- Category and publication time -->

          <p
            class="text-xs uppercase
                   text-gray-500"
          >
            {{ categoryLabel(article.category) }}
            ·
            {{ formatTime(article.publishedAt) }}
          </p>

          <!-- Article headline -->

          <h3
            class="mt-1 line-clamp-2
                   text-sm font-semibold
                   sm:text-base"
          >
            {{
              isKhmer
                ? article.titleKm || article.title
                : article.title
            }}
          </h3>

          <!-- Affected financial assets -->

          <p
            v-if="article.affectedAssets?.length"
            class="mt-2 line-clamp-1
                   text-xs text-gray-500"
          >
            {{
              isKhmer
                ? 'ផលប៉ះពាល់លើ៖'
                : 'Affected:'
            }}

            {{
              article.affectedAssets
                .map(asset => asset.symbol)
                .join(', ')
            }}
          </p>

          <!-- Market impact -->

          <p
            class="mt-1 text-xs font-medium"
            :class="
              impactClass(article.impactLevel)
            "
          >
            {{
              impactLabel(article.impactLevel)
            }}
          </p>

          <!-- Publisher name -->

          <p
            class="mt-1 text-xs text-gray-500"
          >
            {{ article.source }}
          </p>

        </div>

      </button>

    </div>

    <!-- ================================== -->
    <!-- BACKGROUND REQUEST ERRORS -->
    <!-- ================================== -->

    <p
      v-if="error && articles.length"
      class="mt-3 text-sm text-red-500"
    >
      {{ error }}
    </p>

    <!-- ================================== -->
    <!-- LOAD MORE -->
    <!-- ================================== -->

    <button
      v-if="hasMore"
      type="button"
      :disabled="loadingMore || loading"
      class="mt-4 w-full rounded-xl
             border border-gray-200
             py-3 text-sm font-medium
             hover:bg-gray-50
             disabled:opacity-50
             dark:border-zinc-700
             dark:hover:bg-zinc-800"
      @click="
        loadArticles({
          append: true,
        })
      "
    >
      {{
        loadingMore
          ? isKhmer
            ? 'កំពុងផ្ទុក...'
            : 'Loading...'
          : isKhmer
            ? 'មើលអត្ថបទបន្ថែម'
            : 'Load More Articles'
      }}
    </button>

  </section>
</template>
