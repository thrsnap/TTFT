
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
// CATEGORY CONFIGURATION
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

const CATEGORY_STYLES = {
  gold: {
    label: 'XAU',
    color: '#fbbf24',
  },

  crypto: {
    label: 'BTC',
    color: '#f59e0b',
  },

  forex: {
    label: 'FX',
    color: '#38bdf8',
  },

  economy: {
    label: 'ECO',
    color: '#34d399',
  },

  world: {
    label: 'WORLD',
    color: '#60a5fa',
  },

  technology: {
    label: 'TECH',
    color: '#818cf8',
  },

  geopolitics: {
    label: 'GEO',
    color: '#f87171',
  },

  cybersecurity: {
    label: 'CYBER',
    color: '#2dd4bf',
  },
}

// ==========================================
// IMAGE STATE
// ==========================================

const currentSrc = ref('')
const loaded = ref(false)
const failed = ref(false)

const imageKey = ref(0)

const imageStage = ref('original')

const retryCount = ref(0)

const MAX_RETRIES = 1

// ==========================================
// NORMALIZE CATEGORY
// ==========================================

const normalizedCategory = computed(() => {
  const category = String(
    props.category || 'world'
  )
    .trim()
    .toLowerCase()

  return Object.hasOwn(
    CATEGORY_IMAGES,
    category
  )
    ? category
    : 'world'
})

const categoryStyle = computed(() =>
  CATEGORY_STYLES[normalizedCategory.value]
)

const fallbackImage = computed(() =>
  CATEGORY_IMAGES[normalizedCategory.value]
)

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
    Object.values(CATEGORY_IMAGES)
      .includes(source)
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
// SELECT IMAGE SOURCE
// ==========================================

function selectImage(source, stage) {
  loaded.value = false
  failed.value = false

  imageStage.value = stage

  currentSrc.value = source

  imageKey.value++
}

// ==========================================
// INITIALIZE IMAGE
// ==========================================

function initializeImage() {
  retryCount.value = 0

  const originalImage = safeImageUrl(
    props.src
  )

  const isCategoryImage =
    Object.values(CATEGORY_IMAGES)
      .includes(originalImage)

  if (
    originalImage &&
    !isCategoryImage
  ) {
    selectImage(
      originalImage,
      'original'
    )

  } else {
    selectImage(
      fallbackImage.value,
      'fallback'
    )
  }

  if (import.meta.env.DEV) {
    console.log('[NewsImage] Initialized', {
      received: props.src,

      selected: currentSrc.value,

      category: normalizedCategory.value,

      stage: imageStage.value,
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
// IMAGE LOADED SUCCESSFULLY
// ==========================================

function handleLoad(event) {
  if (
    event.target.naturalWidth <= 0
  ) {
    handleError(event)

    return
  }

  loaded.value = true
  failed.value = false

  if (import.meta.env.DEV) {
    console.log('[NewsImage] Loaded', {
      image: event.target.currentSrc,

      width: event.target.naturalWidth,

      height: event.target.naturalHeight,

      stage: imageStage.value,
    })
  }
}

// ==========================================
// IMAGE ERROR HANDLING
// ==========================================

function handleError(event) {
  loaded.value = false

  console.warn('[NewsImage] Load failed', {
    original: props.src,

    failedUrl:
      event?.target?.currentSrc ||
      currentSrc.value,

    category: normalizedCategory.value,

    stage: imageStage.value,

    retryCount: retryCount.value,
  })

  // Retry the original image once.
  // Keep the original URL unchanged.

  if (
    imageStage.value === 'original' &&
    retryCount.value < MAX_RETRIES
  ) {
    retryCount.value++

    imageKey.value++

    return
  }

  // Use the category SVG when
  // the publisher image cannot load.

  if (imageStage.value === 'original') {
    selectImage(
      fallbackImage.value,
      'fallback'
    )

    return
  }

  // If the SVG asset also fails,
  // display the embedded category design.
  // No additional network request required.

  imageStage.value = 'embedded'

  failed.value = true

  currentSrc.value = ''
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

    <!-- Original publisher or category image -->

    <img
      v-if="!failed && currentSrc"
      :key="imageKey"
      :src="currentSrc"
      :alt="alt"
      :loading="
        imageStage === 'fallback' ||
        retryCount > 0
          ? 'eager'
          : loading
      "
      decoding="async"
      draggable="false"
      class="relative block h-full w-full
             object-cover transition-opacity
             duration-300"
      :class="
        loaded
          ? 'opacity-100'
          : 'opacity-0'
      "
      @load="handleLoad"
      @error="handleError"
    />

    <!-- Embedded category fallback -->
    <!-- Works without external image requests -->

    <div
      v-else
      class="absolute inset-0 flex
             h-full w-full flex-col
             items-center justify-center
             overflow-hidden bg-slate-950"
      role="img"
      :aria-label="
        `${normalizedCategory} news illustration`
      "
    >

      <!-- Background grid -->

      <div
        class="pointer-events-none
               absolute inset-0 opacity-20"
        style="
          background-image:
            linear-gradient(
              rgba(255,255,255,0.1) 1px,
              transparent 1px
            ),
            linear-gradient(
              90deg,
              rgba(255,255,255,0.1) 1px,
              transparent 1px
            );
          background-size: 24px 24px;
        "
      />

      <!-- Decorative circle -->

      <div
        class="absolute h-20 w-20
               rounded-full opacity-10"
        :style="{
          backgroundColor: categoryStyle.color
        }"
      />

      <!-- Category label -->

      <span
        class="relative text-xl font-bold
               tracking-wider sm:text-3xl"
        :style="{
          color: categoryStyle.color
        }"
      >
        {{ categoryStyle.label }}
      </span>

      <!-- Branding -->

      <span
        class="relative mt-2 text-[8px]
               font-medium tracking-[0.2em]
               text-slate-400 sm:text-[10px]"
      >
        CMM-FT NEWS
      </span>

      <!-- Category accent -->

      <div
        class="absolute bottom-0 left-0
               h-[3px] w-full"
        :style="{
          backgroundColor: categoryStyle.color
        }"
      />

    </div>

  </div>
</template>
