import {
  createRouter,
  createWebHistory,
} from 'vue-router'

import HomeViews from '../views/HomeViews.vue'
import NewsViews from '../views/NewsViews.vue'
import AcademyViews from '../views/AcademyViews.vue'
import CalendarViews from '../views/CalendarViews.vue'
import AnalysisViews from '../views/AnalysisViews.vue'
import SupportViews from '../views/SupportViews.vue'
import AboutViews from '../views/AboutViews.vue'
import DisclaimerViews from '../views/DisclaimerViews.vue'
import AuthViews from '../views/AuthViews.vue'
import CollaborateViews from '../views/CollaborateViews.vue'
import ForgotPasswordViews from '../views/ForgotPasswordViews.vue'
import ProfileViews from '../views/user/ProfileViews.vue'
import PaymentViews from '../views/user/PaymentViews.vue'
import SignalViews from '../views/SignalViews.vue'
import TraderPostViews from '../views/TraderPostViews.vue'

import DashboardLayout from '../layouts/DashbordLayout.vue'
import DashboardHome from '../views/user/DashboardHome.vue'
import MyCourses from '../views/user/MyCourse.vue'
import MySignal from '../views/user/MySignal.vue'
import MyChallenges from '../views/user/MyChallenges.vue'
import MySupport from '../views/user/MySupport.vue'
import TradeJournalViews from '../views/user/TradeJournalViews.vue'

import CoursePayment from '../views/CoursePayment.vue'
import CourseLessons from '../views/CourseLessons.vue'

import { useAuthStore } from '../store/user/authStore.js'

const pages = [
  // ==========================================
  // PUBLIC PAGES
  // ==========================================

  {
    path: '',
    name: 'home',
    component: HomeViews,
  },
  {
    path: '/academy',
    name: 'academy',
    component: AcademyViews,
  },
  {
    path: '/news/:category(crypto|economy|markets|insider|forex)?',
    name: 'news',
    component: NewsViews,
  },
  {
    path: '/calendar',
    name: 'calendar',
    component: CalendarViews,
  },
  {
    path: '/signal',
    name: 'signal',
    component: SignalViews,
  },
  {
    path: '/getsupport',
    name: 'support',
    component: SupportViews,
  },

  // ==========================================
  // ANALYSIS (HIDDEN FROM NAVBAR)
  // ==========================================

  {
    path: '/analysis',
    name: 'analysis',
    component: AnalysisViews,
  },
  {
    path: '/analysis/:category(ict|pdarray|csnr|sms)',
    name: 'analysis-category',
    component: AnalysisViews,
  },

  // ==========================================
  // OTHER PAGES
  // ==========================================

  {
    path: '/collaborate/:broker?',
    name: 'collaborate',
    component: CollaborateViews,
  },
  {
    path: '/about',
    name: 'about',
    component: AboutViews,
  },
  {
    path: '/disclaimer',
    name: 'disclaimer',
    component: DisclaimerViews,
  },

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  {
    path: '/login',
    name: 'login',
    component: AuthViews,
    props: { mode: 'login' },
  },
  {
    path: '/register',
    name: 'register',
    component: AuthViews,
    props: { mode: 'register' },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: ForgotPasswordViews,
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: ForgotPasswordViews,
    props: { mode: 'reset-password' },
  },
  {
    path: '/verify-email',
    name: 'verify-email',
    component: () =>
      import('../views/VeryfyEmailViews.vue'),
  },

  // ==========================================
  // TRADER POST
  // ==========================================

  {
    path: '/trader-post',
    name: 'trader-post',
    component: TraderPostViews,
    meta: {
      requiresAuth: true,
    },
  },
  {
    path: '/journal',
    name: 'journal',
    redirect: (to) => ({
      name: 'trader-post',

      params:
        to.params.lang === 'km'
          ? { lang: 'km' }
          : {},

      query: to.query,
      hash: to.hash,
    }),
  },

  // ==========================================
  // OLD PROFILE REDIRECT
  // ==========================================

  {
    path: '/profile',
    redirect: (to) => ({
      name: 'profile',

      params:
        to.params.lang === 'km'
          ? { lang: 'km' }
          : {},

      query: to.query,
      hash: to.hash,
    }),
  },

  // ==========================================
  // PAYMENTS AND COURSES
  // ==========================================

  {
    path: '/payment',
    name: 'payment',
    component: PaymentViews,
    meta: {
      requiresAuth: true,
    },
  },
  {
    path: '/payment/course/:courseId',
    name: 'course-payment',
    component: CoursePayment,
    meta: {
      requiresAuth: true,
    },
  },
  {
    path: '/academy/course/:courseId/lessons',
    name: 'course-lessons',
    component: CourseLessons,
    meta: {
      requiresAuth: true,
    },
  },

  // ==========================================
  // USER DASHBOARD
  // ==========================================

  {
    path: '/dashboard',
    component: DashboardLayout,

    meta: {
      requiresAuth: true,
      hidePublicLayout: true,
    },

    children: [
      {
        path: '',
        name: 'dashboard',
        component: DashboardHome,
      },
      {
        path: 'trade-journal',
        name: 'trade-journal',
        component: TradeJournalViews,
      },
      {
        path: 'profile',
        name: 'profile',
        component: ProfileViews,
      },
      {
        path: 'courses',
        name: 'my-courses',
        component: MyCourses,
      },
      {
        path: 'signals',
        name: 'my-signals',
        component: MySignal,
      },
      {
        path: 'challenges',
        name: 'my-challenges',
        component: MyChallenges,
      },
      {
        path: 'support',
        name: 'my-support',
        component: MySupport,
      },
    ],
  },
]

// ==========================================
// LOCALIZED ROUTES
// ==========================================

// English: /calendar
// Khmer: /km/calendar

const routes = pages.map((page) => ({
  ...page,
  path: `/:lang(km)?${page.path}`,
}))

// ==========================================
// CREATE ROUTER
// ==========================================

const router = createRouter({
  history: createWebHistory(
    import.meta.env.BASE_URL
  ),

  routes,

  scrollBehavior() {
    return {
      top: 0,
    }
  },
})

// ==========================================
// AUTHENTICATION GUARD
// ==========================================

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  const requiresAuth = Boolean(
    to.meta.requiresAuth
  )

  try {
    if (!auth.isAuthenticated) {
      await auth.restoreSession(requiresAuth)
    }
  } catch (error) {
    console.error(
      'Session check failed:',
      error
    )

    if (requiresAuth) {
      return false
    }

    return
  }

  if (
    requiresAuth &&
    !auth.isAuthenticated
  ) {
    return {
      name: 'login',

      params:
        to.params.lang === 'km'
          ? { lang: 'km' }
          : {},

      query: {
        redirect: to.fullPath,
      },
    }
  }
})

export default router