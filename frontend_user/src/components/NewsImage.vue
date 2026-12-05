
<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  src: {
    type: String,
    default: '',
  },

  category: {
    type: String,
    default: 'world',
  },

  alt: {
    type: String,
    default: '',
  },

  loading: {
    type: String,
    default: 'lazy',
  },
})

// ==========================================
// FALLBACK IMAGES
// ==========================================

const CATEGORY_IMAGES = {
  gold: '/images/news/gold.svg',
  crypto: '/images/news/crypto.svg',
  forex: '/images/news/forex.svg',
  economy: '/images/news/economy.svg',
  world: '/images/news/world.svg',
  technology: '/images/news/technology.svg',
  geopolitics: '/images/news/geopolitics.svg',
  cybersecurity: '/images/news/cybersecurity.svg',
}

const currentSrc = ref('')
const failed = ref(false)
const loaded = ref(false)

const fallbackImage = computed(() => {
  const category = String(
    props.category || 'world'
  ).toLowerCase()

  return Object.hasOwn(
    CATEGORY_IMAGES,
    category
  )
    ? CATEGORY_IMAGES[category]
    : CATEGORY_IMAGES.world
})

// ==========================================
// VALIDATE IMAGE URL
// ==========================================

function safeImageUrl(value) {
  if (
    typeof value !== 'string' ||
    !value.trim()
  ) {
    return ''
  }

  const source = value.trim()

  if (
    Object.values(CATEGORY_IMAGES).includes(source)
  ) {
    return source
  }

  try {
    const url = new URL(source)

    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password
    ) {
      return ''
    }

    return url.href

  } catch {
    return ''
  }
}

// ==========================================
// PRIORITIZE PUBLISHER IMAGE
// ==========================================

function initializeImage() {
  failed.value = false
  loaded.value = false

  const originalImage = safeImageUrl(
    props.src
  )

  currentSrc.value =
    originalImage ||
    fallbackImage.value

  if (import.meta.env.DEV) {
    console.log('[NewsImage] Initialized', {
      received: props.src,
      selected: currentSrc.value,
      category: props.category,
    })
  }
}

watch(
  [
    () => props.src,
    () => props.category,
  ],

  initializeImage,

  {
    immediate: true,
  }
)

// ==========================================
// IMAGE LOADED
// ==========================================

function handleLoad(event) {
  loaded.value = true

  if (import.meta.env.DEV) {
    console.log('[NewsImage] Loaded', {
      image: event.target.currentSrc,
      width: event.target.naturalWidth,
      height: event.target.naturalHeight,
    })
  }
}

// ==========================================
// IMAGE ERROR
// ==========================================

function handleError(event) {
  loaded.value = false

  if (import.meta.env.DEV) {
    console.warn('[NewsImage] Load failed', {
      original: props.src,
      failedUrl: event.target.currentSrc,
      fallback: fallbackImage.value,
    })
  }

  // Use fallback only if publisher image fails.

  if (
    currentSrc.value !== fallbackImage.value
  ) {
    currentSrc.value = fallbackImage.value
    return
  }

  failed.value = true
}
</script>

<template>
  <div
    class="relative flex h-full w-full
           items-center justify-center
           overflow-hidden bg-gray-100
           dark:bg-zinc-800"
  >

    <!-- Loading skeleton -->

    <div
      v-if="!loaded && !failed"
      class="absolute inset-0 animate-pulse
             bg-gray-200 dark:bg-zinc-700"
    />

    <!-- Publisher image or fallback -->

    <img
      v-if="!failed && currentSrc"
      :key="currentSrc"
      :src="currentSrc"
      :alt="alt"
      :loading="loading"
      decoding="async"
      class="relative h-full w-full
             object-cover transition-opacity
             duration-300"
      :class="loaded ? 'opacity-100' : 'opacity-0'"
      @load="handleLoad"
      @error="handleError"
    />

    <!-- Final fallback -->

    <div
      v-else
      class="flex flex-col items-center
             justify-center gap-2
             text-gray-400"
    >

      <svg
        class="h-7 w-7"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >

        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="2"
        />

        <circle
          cx="8.5"
          cy="8.5"
          r="1.5"
        />

        <path d="m21 15-5-5L5 21" />

      </svg>

      <span class="text-xs font-semibold">
        CMM-FT
      </span>

    </div>
  </div>
</template>
