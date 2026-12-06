
<script setup>
import { ref, watch } from 'vue'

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
// IMAGE STATE
// ==========================================

const currentSrc = ref('')
const loaded = ref(false)
const failed = ref(false)

const imageKey = ref(0)
const retryCount = ref(0)

const MAX_RETRIES = 1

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

  // Reject local category fallback images

  if (
    source.startsWith('/images/news/')
  ) {
    return ''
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

    // Reject hosted category fallback images

    if (
      url.pathname.startsWith('/images/news/')
    ) {
      return ''
    }

    return url.href

  } catch {
    return ''
  }
}

// ==========================================
// INITIALIZE IMAGE
// ==========================================

function initializeImage() {
  loaded.value = false

  retryCount.value = 0

  currentSrc.value = safeImageUrl(
    props.src
  )

  failed.value = !currentSrc.value

  imageKey.value++
}

// Watch for updated publisher image URLs

watch(
  () => props.src,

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
    handleError()

    return
  }

  loaded.value = true
  failed.value = false
}

// ==========================================
// IMAGE ERROR HANDLING
// ==========================================

function handleError() {
  loaded.value = false

  // Retry original publisher image once

  if (
    currentSrc.value &&
    retryCount.value < MAX_RETRIES
  ) {
    retryCount.value++

    imageKey.value++

    return
  }

  // Display empty image placeholder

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

    <!-- ================================= -->
    <!-- LOADING SKELETON                  -->
    <!-- ================================= -->

    <div
      v-if="currentSrc && !loaded && !failed"
      class="absolute inset-0 animate-pulse
             bg-gray-200 dark:bg-zinc-700"
    />

    <!-- ================================= -->
    <!-- ORIGINAL PUBLISHER IMAGE          -->
    <!-- ================================= -->

    <img
      v-if="currentSrc && !failed"
      :key="imageKey"
      :src="currentSrc"
      :alt="alt"
      :loading="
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

    <!-- ================================= -->
    <!-- EMPTY IMAGE PLACEHOLDER           -->
    <!-- ================================= -->

    <div
      v-else
      class="absolute inset-0 flex
             items-center justify-center
             select-none"
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-10 w-10 text-gray-400
               dark:text-zinc-600
               sm:h-12 sm:w-12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="3"
        />

        <circle
          cx="8.5"
          cy="8.5"
          r="1.5"
        />

        <path
          d="m21 15-5-5L5 21"
        />
      </svg>
    </div>

  </div>
</template>
