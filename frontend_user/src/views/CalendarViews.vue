<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import ImpactNews from '../components/impactnew.vue'
import YouTubeLiveBanner from '../components/YouTubeLiveBanner.vue'

const route = useRoute()

const isKhmer = computed(
  () => route.params.lang === 'km'
)
</script>

<template>
  <YouTubeLiveBanner />

  <main
    :class="{ 'khmer-calendar': isKhmer }"
    :lang="isKhmer ? 'km' : 'en'"
    class="min-h-screen bg-(--page-bg)
      px-3 py-6 text-(--text-color)
      transition-colors duration-300
      sm:px-6 sm:py-10"
  >
    <div class="mx-auto min-w-0 max-w-7xl">

      <!-- Calendar header -->

      <header class="mb-6 sm:mb-8">

        <h1 class="text-2xl font-bold sm:text-4xl">
          {{
            isKhmer
              ? 'ប្រតិទិនសេដ្ឋកិច្ច'
              : 'Economic Calendar'
          }}
        </h1>

        <p
          class="mt-2 text-sm leading-relaxed
            text-(--muted-color)"
        >
          {{
            isKhmer
              ? 'តាមដានព្រឹត្តិការណ៍សេដ្ឋកិច្ច និងទិន្នន័យហិរញ្ញវត្ថុសំខាន់ៗ'
              : 'Track global economic events and key financial data.'
          }}
        </p>

      </header>

      <!-- Existing Economic Calendar -->

      <ImpactNews />

    </div>
  </main>
</template>

<style scoped>
.khmer-calendar {
  font-family: 'Kantumruy Pro', sans-serif;
  line-height: 1.8;
  letter-spacing: normal;
}

.khmer-calendar h1 {
  font-weight: 700;
  line-height: 1.7;
}

.khmer-calendar p {
  font-weight: 400;
  line-height: 1.8;
}

.khmer-calendar :deep(button),
.khmer-calendar :deep(select),
.khmer-calendar :deep(input) {
  font-family: inherit;
}
</style>