const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:5000'
)
  .trim()
  .replace(/\/+$/, '')

async function request(path) {
  const response = await fetch(
    `${BASE_URL}/api/ai-news${path}`,
    {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
    }
  )

  let data

  try {
    data = await response.json()
  } catch {
    throw new Error(
      'Invalid response from news API'
    )
  }

  if (!response.ok || !data.success) {
    throw new Error(
      data.message || 'Unable to load news'
    )
  }

  return data
}

// Breaking News
export function getBreakingNews({
  category = 'all',
  limit = 20,
} = {}) {
  const params = new URLSearchParams({
    category,
    limit: String(limit),
  })

  return request(`/breaking?${params}`)
}

// Latest Articles
export function getLatestArticles({
  category = 'all',
  page = 1,
  limit = 10,
} = {}) {
  const params = new URLSearchParams({
    category,
    page: String(page),
    limit: String(limit),
  })

  return request(`/latest?${params}`)
}

// Article Details
export function getArticleDetails(id) {
  return request(
    `/article/${encodeURIComponent(id)}`
  )
}