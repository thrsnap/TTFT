
<script setup>
import {
  ref,
  nextTick,
  onUnmounted,
} from 'vue'

import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

import {
  faHeadset,
  faMinus,
  faPaperPlane,
  faChevronRight,
} from '@fortawesome/free-solid-svg-icons'

// ==========================================
// CHAT STATE
// ==========================================

const isOpen = ref(false)
const message = ref('')
const isTyping = ref(false)

// Demo availability.
// Connect to the real backend later.
const isOnline = ref(true)

const chatBody = ref(null)
const messageInput = ref(null)

let replyTimer = null
let disposed = false
let messageId = 1

const messages = ref([
  {
    id: messageId,
    role: 'assistant',
    content:
      'Hello! Welcome to CMM-FT. How can we help you today?',
  },
])

const quickQuestions = [
  'Account and login',
  'Payment and subscription',
  'Academy and courses',
  'Daily and News Signals',
  'Contact support',
]

// ==========================================
// SCROLL TO LATEST MESSAGE
// ==========================================

async function scrollToBottom() {
  await nextTick()

  if (chatBody.value) {
    chatBody.value.scrollTop =
      chatBody.value.scrollHeight
  }
}

// ==========================================
// OPEN AND CLOSE CHAT
// ==========================================

async function toggleChat() {
  isOpen.value = !isOpen.value

  if (isOpen.value) {
    await scrollToBottom()
  }
}

function closeChat() {
  isOpen.value = false
}

// ==========================================
// TEMPORARY DEMO RESPONSE
// ==========================================

function getDemoResponse(text) {
  const question = text.toLowerCase()

  if (
    question.includes('account') ||
    question.includes('login')
  ) {
    return 'For account assistance, please describe the login or registration problem you are experiencing.'
  }

  if (
    question.includes('payment') ||
    question.includes('subscription')
  ) {
    return 'Please tell us which subscription or payment service you need assistance with.'
  }

  if (
    question.includes('academy') ||
    question.includes('course')
  ) {
    return 'You can explore our available trading courses in the Academy section.'
  }

  if (question.includes('signal')) {
    return 'CMM-FT offers Daily Signals and News Signals. Which service would you like to know more about?'
  }

  if (question.includes('contact')) {
    return 'You can contact our support team through the Get Support page.'
  }

  return 'This is a support chat preview. Live AI assistance will be available after the backend is connected.'
}

// ==========================================
// SEND MESSAGE
// ==========================================

async function sendMessage(value = message.value) {
  const text = String(value).trim()

  if (
    !text ||
    !isOnline.value ||
    isTyping.value ||
    text.length > 1000 ||
    disposed
  ) {
    return
  }

  messages.value.push({
    id: ++messageId,
    role: 'user',
    content: text,
  })

  message.value = ''
  isTyping.value = true

  await scrollToBottom()

  if (disposed) return

  // Temporary demo response.
  // Replace with Gemini API later.

  replyTimer = window.setTimeout(async () => {
    replyTimer = null

    if (disposed) return

    messages.value.push({
      id: ++messageId,
      role: 'assistant',
      content: getDemoResponse(text),
    })

    isTyping.value = false

    await scrollToBottom()
  }, 800)
}

// ==========================================
// KEYBOARD HANDLING
// ==========================================

function handleEnter(event) {
  // Support Khmer and other IME keyboards.

  if (event.isComposing) return

  // Shift + Enter creates a new line.

  if (event.shiftKey) return

  event.preventDefault()

  sendMessage()
}

// ==========================================
// CLEANUP
// ==========================================

onUnmounted(() => {
  disposed = true

  if (replyTimer !== null) {
    window.clearTimeout(replyTimer)
    replyTimer = null
  }
})
</script>

<template>
  <div
    class="fixed bottom-5 right-5 z-[100]
           flex flex-col items-end gap-2
           max-[480px]:bottom-3
           max-[480px]:right-3"
    @keydown.esc="closeChat"
  >

    <!-- ================================= -->
    <!-- SUPPORT CHAT WINDOW               -->
    <!-- ================================= -->

    <Transition name="support-chat">

      <section
        v-if="isOpen"
        id="cmm-support-chat"
        aria-label="CMM-FT Support"
        class="flex h-[500px] w-[360px]
               max-h-[calc(100dvh-130px)]
               flex-col overflow-hidden
               rounded-2xl
               border border-(--border-color)
               bg-(--surface-bg)
               text-(--text-color)
               shadow-xl
               max-[480px]:w-[calc(100vw-24px)]
               max-[480px]:max-h-[calc(100dvh-100px)]"
      >

        <!-- ================================= -->
        <!-- CHAT HEADER                       -->
        <!-- ================================= -->

        <header
          class="flex shrink-0 items-center
                 gap-3 border-b
                 border-(--border-color)
                 px-4 py-4"
        >

          <!-- Support avatar -->

          <div
            class="flex h-11 w-11 shrink-0
                   items-center justify-center
                   rounded-xl bg-indigo-400/10
                   text-xl text-indigo-400"
          >
            <FontAwesomeIcon :icon="faHeadset" />
          </div>

          <!-- Support information -->

          <div class="min-w-0 flex-1">

            <h2 class="text-sm font-semibold">
              CMM-FT Support
            </h2>

            <p
              class="mt-1 text-xs
                     text-(--muted-color)"
            >
              Automated customer support
            </p>

          </div>

          <!-- Minimize -->

          <button
            type="button"
            aria-label="Minimize support chat"
            class="flex h-8 w-8 cursor-pointer
                   items-center justify-center
                   rounded-lg
                   text-(--muted-color)
                   transition-colors
                   hover:bg-(--hover-bg)
                   hover:text-(--text-color)"
            @click="closeChat"
          >
            <FontAwesomeIcon :icon="faMinus" />
          </button>

        </header>

        <!-- ================================= -->
        <!-- CHAT MESSAGES                     -->
        <!-- ================================= -->

        <div
          ref="chatBody"
          role="log"
          aria-live="polite"
          class="min-h-0 flex-1 space-y-4
                 overflow-y-auto
                 overscroll-contain
                 bg-(--page-bg)
                 px-4 py-5
                 support-scrollbar"
        >

          <p
            class="text-center text-xs
                   text-(--muted-color)"
          >
            Welcome to CMM-FT
          </p>

          <!-- Message bubbles -->

          <div
            v-for="item in messages"
            :key="item.id"
            class="flex items-start gap-2"
            :class="
              item.role === 'user'
                ? 'justify-end'
                : 'justify-start'
            "
          >

            <!-- Assistant avatar -->

            <div
              v-if="item.role === 'assistant'"
              class="flex h-7 w-7 shrink-0
                     items-center justify-center
                     rounded-full
                     bg-indigo-400/10
                     text-xs text-indigo-400"
            >
              <FontAwesomeIcon :icon="faHeadset" />
            </div>

            <!-- Message content -->

            <div
              class="max-w-[85%]
                     whitespace-pre-wrap
                     wrap-anywhere
                     rounded-xl px-3.5 py-3
                     text-sm leading-6"
              :class="
                item.role === 'user'
                  ? 'rounded-tr-sm bg-indigo-400 text-slate-950'
                  : 'rounded-tl-sm border border-(--border-color) bg-(--surface-bg) text-(--text-color)'
              "
            >
              {{ item.content }}
            </div>

          </div>

          <!-- ================================= -->
          <!-- QUICK SUPPORT QUESTIONS           -->
          <!-- ================================= -->

          <div
            v-if="messages.length === 1"
            class="space-y-2 pl-9"
          >

            <button
              v-for="question in quickQuestions"
              :key="question"
              type="button"
              :disabled="isTyping || !isOnline"
              class="flex w-full cursor-pointer
                     items-center justify-between
                     gap-2 rounded-lg
                     border border-(--border-color)
                     bg-(--surface-bg)
                     px-3 py-3
                     text-left text-xs
                     text-(--text-color)
                     transition-colors
                     hover:border-indigo-400
                     hover:bg-indigo-400/5
                     disabled:cursor-not-allowed
                     disabled:opacity-50"
              @click="sendMessage(question)"
            >

              <span>
                {{ question }}
              </span>

              <FontAwesomeIcon
                :icon="faChevronRight"
                class="shrink-0 text-indigo-400"
              />

            </button>

          </div>

          <!-- ================================= -->
          <!-- TYPING ANIMATION                  -->
          <!-- ================================= -->

          <div
            v-if="isTyping"
            class="flex items-start gap-2"
            role="status"
            aria-label="Support is typing"
          >

            <div
              class="flex h-7 w-7 shrink-0
                     items-center justify-center
                     rounded-full
                     bg-indigo-400/10
                     text-xs text-indigo-400"
            >
              <FontAwesomeIcon :icon="faHeadset" />
            </div>

            <div
              class="flex items-center gap-1.5
                     rounded-xl border
                     border-(--border-color)
                     bg-(--surface-bg)
                     px-4 py-4"
            >

              <span class="typing-dot" />
              <span class="typing-dot" />
              <span class="typing-dot" />

            </div>

          </div>

        </div>

        <!-- ================================= -->
        <!-- MESSAGE INPUT                     -->
        <!-- ================================= -->

        <footer
          class="shrink-0 border-t
                 border-(--border-color)
                 bg-(--surface-bg)
                 px-3 py-3"
        >

          <!-- Offline message -->

          <p
            v-if="!isOnline"
            role="status"
            class="mb-3 rounded-lg
                   border border-(--border-color)
                   px-3 py-2 text-xs
                   text-(--muted-color)"
          >
            Support is temporarily unavailable.
            Please try again later.
          </p>

          <form
            class="flex items-end gap-2"
            @submit.prevent="sendMessage()"
          >

            <textarea
              ref="messageInput"
              v-model="message"
              rows="1"
              maxlength="1000"
              :disabled="!isOnline"
              aria-label="Support message"
              :placeholder="
                isOnline
                  ? 'Write a message...'
                  : 'Support is unavailable'
              "
              class="min-h-11 max-h-28
                     min-w-0 flex-1
                     resize-none rounded-lg
                     border border-(--border-color)
                     bg-(--input-bg)
                     px-3 py-3
                     text-sm text-(--text-color)
                     placeholder:text-(--muted-color)
                     outline-none
                     transition-colors
                     focus:border-indigo-400
                     disabled:opacity-50"
              @keydown.enter="handleEnter"
            />

            <!-- Send button -->

            <button
              type="submit"
              aria-label="Send message"
              :disabled="
                !message.trim() ||
                isTyping ||
                !isOnline
              "
              class="flex h-11 w-11 shrink-0
                     cursor-pointer items-center
                     justify-center rounded-lg
                     bg-indigo-400 text-slate-950
                     transition-colors
                     hover:bg-indigo-300
                     disabled:cursor-not-allowed
                     disabled:opacity-40"
            >

              <FontAwesomeIcon :icon="faPaperPlane" />

            </button>

          </form>

          <p
            class="mt-2 text-center text-[10px]
                   text-(--muted-color)"
          >
            CMM-FT Support · Demo mode
          </p>

        </footer>

      </section>

    </Transition>

    <!-- ====================================== -->
    <!-- ANIMATED SUPPORT ROBOT                 -->
    <!-- ====================================== -->

    <button
      type="button"
      :aria-label="
        isOpen
          ? 'Close support chat'
          : 'Open support chat'
      "
      :aria-expanded="isOpen"
      :aria-controls="
        isOpen
          ? 'cmm-support-chat'
          : undefined
      "
      class="robot-launcher
             relative h-24 w-24 shrink-0
             cursor-pointer border-0
             bg-transparent p-0
             outline-none
             transition-transform duration-200
             hover:scale-105
             focus-visible:outline-2
             focus-visible:outline-indigo-400
             max-[768px]:h-20
             max-[768px]:w-20
             max-[480px]:h-[72px]
             max-[480px]:w-[72px]"
      @click="toggleChat"
    >

      <div class="support-robot">

        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 130 130"
          fill="none"
          aria-hidden="true"
          class="robot-svg"
        >

          <!-- ================================= -->
          <!-- ROBOT COLORS                      -->
          <!-- ================================= -->

          <defs>

            <linearGradient
              id="cmmBotShell"
              x1="0%"
              y1="0%"
              x2="80%"
              y2="100%"
            >
              <stop offset="0%" stop-color="#F1F5F9" />
              <stop offset="45%" stop-color="#C7D2FE" />
              <stop offset="100%" stop-color="#6366A5" />
            </linearGradient>

            <linearGradient
              id="cmmBotVisor"
              x1="0%"
              y1="0%"
              x2="40%"
              y2="100%"
            >
              <stop offset="0%" stop-color="#24334C" />
              <stop offset="100%" stop-color="#080E19" />
            </linearGradient>

            <linearGradient
              id="cmmBotEar"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stop-color="#A5B4FC" />
              <stop offset="100%" stop-color="#4338A0" />
            </linearGradient>

            <linearGradient
              id="cmmBotBody"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stop-color="#E0E7FF" />
              <stop offset="100%" stop-color="#818CF8" />
            </linearGradient>

          </defs>

          <!-- ================================= -->
          <!-- ROBOT BODY                        -->
          <!-- ================================= -->

          <!-- Neck -->

          <rect
            x="62"
            y="76"
            width="24"
            height="15"
            rx="6"
            fill="#25264C"
          />

          <!-- Right arm -->

          <rect
            x="96"
            y="86"
            width="18"
            height="29"
            rx="9"
            transform="rotate(-15 96 86)"
            fill="url(#cmmBotShell)"
            stroke="#818CF8"
            stroke-width="1"
          />

          <!-- Body shell -->

          <rect
            x="47"
            y="82"
            width="54"
            height="36"
            rx="17"
            fill="url(#cmmBotBody)"
            stroke="#A5B4FC"
            stroke-width="1"
          />

          <!-- Chest badge -->

          <rect
            x="60"
            y="89"
            width="28"
            height="23"
            rx="7"
            fill="#373576"
          />

          <!-- Trading bar icon -->

          <g fill="#C7D2FE">

            <rect
              x="65"
              y="101"
              width="4"
              height="6"
              rx="1"
            />

            <rect
              x="72"
              y="96"
              width="4"
              height="11"
              rx="1"
            />

            <rect
              x="79"
              y="91"
              width="4"
              height="16"
              rx="1"
            />

          </g>

          <!-- ================================= -->
          <!-- ANIMATED WAVING HAND              -->
          <!-- ================================= -->

          <g class="robot-hand">

            <!-- Shoulder connection -->

            <circle
              cx="47"
              cy="97"
              r="10"
              fill="#4338A0"
            />

            <!-- Arm -->

            <path
              d="M46 98 Q35 96 27 78"
              stroke="url(#cmmBotShell)"
              stroke-width="17"
              stroke-linecap="round"
            />

            <!-- Wrist -->

            <rect
              x="17"
              y="74"
              width="20"
              height="9"
              rx="4"
              fill="#4338A0"
            />

            <!-- Palm -->

            <rect
              x="15"
              y="59"
              width="24"
              height="22"
              rx="9"
              fill="url(#cmmBotShell)"
              stroke="#818CF8"
              stroke-width="0.8"
            />

            <!-- Finger 1 -->

            <rect
              x="12"
              y="49"
              width="6"
              height="18"
              rx="3"
              transform="rotate(-12 15 58)"
              fill="#C7D2FE"
            />

            <!-- Finger 2 -->

            <rect
              x="20"
              y="44"
              width="6"
              height="21"
              rx="3"
              fill="#E0E7FF"
            />

            <!-- Finger 3 -->

            <rect
              x="28"
              y="48"
              width="6"
              height="19"
              rx="3"
              fill="#C7D2FE"
            />

            <!-- Thumb -->

            <rect
              x="35"
              y="60"
              width="7"
              height="14"
              rx="3.5"
              transform="rotate(20 38 67)"
              fill="#A5B4FC"
            />

          </g>

          <!-- ================================= -->
          <!-- ROBOT HEADPHONES                  -->
          <!-- ================================= -->

          <rect
            x="24"
            y="35"
            width="18"
            height="31"
            rx="8"
            fill="url(#cmmBotEar)"
          />

          <rect
            x="105"
            y="35"
            width="18"
            height="31"
            rx="8"
            fill="url(#cmmBotEar)"
          />

          <!-- Headphone accents -->

          <path
            d="M29 43 V58"
            stroke="#C7D2FE"
            stroke-width="2.5"
            stroke-linecap="round"
          />

          <path
            d="M118 43 V58"
            stroke="#C7D2FE"
            stroke-width="2.5"
            stroke-linecap="round"
          />

          <!-- ================================= -->
          <!-- ROBOT HEAD                        -->
          <!-- ================================= -->

          <rect
            x="32"
            y="13"
            width="83"
            height="72"
            rx="30"
            fill="url(#cmmBotShell)"
            stroke="#A5B4FC"
            stroke-width="1.2"
          />

          <!-- Indigo top accent -->

          <path
            d="M55 15 Q74 7 93 15 L86 24 H62 Z"
            fill="#818CF8"
          />

          <!-- Face display -->

          <rect
            x="40"
            y="26"
            width="67"
            height="49"
            rx="20"
            fill="url(#cmmBotVisor)"
            stroke="#6366A5"
            stroke-width="1"
          />

          <!-- Screen reflection -->

          <path
            d="M48 36 Q60 29 80 32"
            stroke="#FFFFFF"
            stroke-opacity=".12"
            stroke-width="2"
            stroke-linecap="round"
          />

          <!-- ================================= -->
          <!-- ANIMATED ROBOT EYES               -->
          <!-- ================================= -->

          <g class="robot-eyes">

            <!-- Left eye -->

            <path
              d="M51 50 Q58 39 65 50"
              stroke="#A5B4FC"
              stroke-width="4"
              stroke-linecap="round"
            />

            <!-- Right eye -->

            <path
              d="M83 50 Q90 39 97 50"
              stroke="#A5B4FC"
              stroke-width="4"
              stroke-linecap="round"
            />

          </g>

          <!-- Friendly smile -->

          <path
            d="M65 60 Q74 69 83 60"
            stroke="#A5B4FC"
            stroke-width="3.5"
            stroke-linecap="round"
          />

          <!-- ================================= -->
          <!-- HEADSET MICROPHONE                -->
          <!-- ================================= -->

          <path
            d="M111 59 Q112 80 86 80"
            stroke="#4338A0"
            stroke-width="5"
            stroke-linecap="round"
          />

          <path
            d="M111 59 Q112 80 86 80"
            stroke="#818CF8"
            stroke-width="2.5"
            stroke-linecap="round"
          />

          <rect
            x="78"
            y="76"
            width="13"
            height="7"
            rx="3.5"
            fill="#A5B4FC"
          />

        </svg>

        <!-- ================================= -->
        <!-- ONLINE STATUS LIGHT               -->
        <!-- ================================= -->

        <span
          v-if="!isOpen"
          class="robot-online-light"
          :class="{
            'robot-offline-light': !isOnline
          }"
          aria-hidden="true"
        >

          <!-- Animated green pulse -->

          <span
            v-if="isOnline"
            class="robot-online-pulse"
          />

          <!-- Solid status light -->

          <span class="robot-online-dot" />

        </span>

      </div>

    </button>

  </div>
</template>

<style scoped>
/* ========================================= */
/* CHAT WINDOW TRANSITION                    */
/* ========================================= */

.support-chat-enter-active,
.support-chat-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.support-chat-enter-from,
.support-chat-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

/* ========================================= */
/* CHAT SCROLLBAR                            */
/* ========================================= */

.support-scrollbar {
  scrollbar-width: thin;
  scrollbar-color: #818cf8 transparent;
}

/* ========================================= */
/* ROBOT LAUNCHER                            */
/* ========================================= */

.robot-launcher {
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}

.support-robot {
  position: relative;

  width: 100%;
  height: 100%;

  animation:
    robot-floating 3s ease-in-out infinite;
}

.robot-svg {
  display: block;

  width: 100%;
  height: 100%;

  overflow: visible;

  filter: drop-shadow(
    0 3px 4px rgba(0, 0, 0, 0.18)
  );
}

/* ========================================= */
/* FLOATING ANIMATION                        */
/* ========================================= */

@keyframes robot-floating {
  0%,
  100% {
    transform: translateY(0);
  }

  50% {
    transform: translateY(-4px);
  }
}

/* ========================================= */
/* WAVING HAND ANIMATION                     */
/* ========================================= */

.robot-hand {
  transform-box: view-box;
  transform-origin: 47px 97px;

  animation:
    robot-wave 4s ease-in-out infinite;
}

@keyframes robot-wave {
  0%,
  100% {
    transform: rotate(0deg);
  }

  10% {
    transform: rotate(-18deg);
  }

  20% {
    transform: rotate(12deg);
  }

  30% {
    transform: rotate(-18deg);
  }

  40% {
    transform: rotate(12deg);
  }

  50%,
  90% {
    transform: rotate(0deg);
  }
}

/* ========================================= */
/* EYE BLINKING ANIMATION                    */
/* ========================================= */

.robot-eyes {
  transform-box: fill-box;
  transform-origin: center;

  animation:
    robot-blink 4.5s infinite;
}

@keyframes robot-blink {
  0%,
  44%,
  49%,
  100% {
    transform: scaleY(1);
  }

  46% {
    transform: scaleY(0.08);
  }
}

/* ========================================= */
/* ROBOT ONLINE LIGHT                        */
/* ========================================= */

.robot-online-light {
  position: absolute;

  top: 8%;
  right: 5%;

  width: 13px;
  height: 13px;

  pointer-events: none;

  z-index: 2;
}

/* Solid green light */

.robot-online-dot {
  position: absolute;
  inset: 0;

  box-sizing: border-box;

  border-radius: 50%;

  background-color: #22c55e;

  border: 2px solid var(--page-bg, #111827);

  z-index: 2;
}

/* Animated pulse */

.robot-online-pulse {
  position: absolute;
  inset: 1px;

  border-radius: 50%;

  background-color: #22c55e;

  animation:
    robot-online-ping 2s ease-out infinite;

  z-index: 1;
}

/* Offline indicator */

.robot-offline-light .robot-online-dot {
  background-color: #9ca3af;
}

/* Online light animation */

@keyframes robot-online-ping {
  0% {
    transform: scale(1);
    opacity: 0.7;
  }

  75%,
  100% {
    transform: scale(2.1);
    opacity: 0;
  }
}

/* ========================================= */
/* TYPING INDICATOR                          */
/* ========================================= */

.typing-dot {
  width: 6px;
  height: 6px;

  border-radius: 50%;

  background-color: var(--muted-color);

  animation:
    support-typing 1.2s infinite;
}

.typing-dot:nth-child(2) {
  animation-delay: 0.15s;
}

.typing-dot:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes support-typing {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }

  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

/* ========================================= */
/* MOBILE ONLINE LIGHT                       */
/* ========================================= */

@media (max-width: 768px) {
  .robot-online-light {
    width: 12px;
    height: 12px;
  }
}

@media (max-width: 480px) {
  .robot-online-light {
    width: 11px;
    height: 11px;
  }
}

/* ========================================= */
/* REDUCED MOTION                            */
/* ========================================= */

@media (prefers-reduced-motion: reduce) {
  .support-chat-enter-active,
  .support-chat-leave-active {
    transition: none;
  }

  .support-robot,
  .robot-eyes,
  .robot-hand,
  .robot-online-pulse,
  .typing-dot {
    animation: none;
  }

  .robot-online-pulse {
    display: none;
  }
}
</style>
