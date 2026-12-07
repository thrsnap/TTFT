
<template>
  <div class="support-bot" aria-hidden="true">
    <svg viewBox="0 0 130 130" fill="none">
      <defs>
        <linearGradient id="botShell" x2="0.8" y2="1">
          <stop stop-color="#F1F5F9" />
          <stop offset=".5" stop-color="#C7D2FE" />
          <stop offset="1" stop-color="#6366A5" />
        </linearGradient>

        <linearGradient id="botVisor" x2=".4" y2="1">
          <stop stop-color="#24334C" />
          <stop offset="1" stop-color="#080E19" />
        </linearGradient>

        <linearGradient id="botEar" x2="1" y2="1">
          <stop stop-color="#A5B4FC" />
          <stop offset="1" stop-color="#4338A0" />
        </linearGradient>
      </defs>

      <!-- Body -->
      <rect
        x="47" y="79"
        width="54" height="39"
        rx="17"
        fill="url(#botShell)"
      />

      <!-- Chest badge -->
      <rect
        x="61" y="88"
        width="26" height="23"
        rx="7"
        fill="#4338A0"
      />

      <!-- Trading bars -->
      <g fill="#C7D2FE">
        <rect x="66" y="100" width="4" height="7" rx="1" />
        <rect x="72" y="95" width="4" height="12" rx="1" />
        <rect x="78" y="91" width="4" height="16" rx="1" />
      </g>

      <!-- Right arm -->
      <rect
        x="94" y="88"
        width="17" height="28"
        rx="8"
        transform="rotate(-15 94 88)"
        fill="url(#botShell)"
      />

      <!-- Animated waving hand -->
      <g class="bot-hand">

        <!-- Arm -->
        <rect
          x="27" y="75"
          width="18" height="33"
          rx="9"
          transform="rotate(-35 36 92)"
          fill="url(#botShell)"
        />

        <!-- Palm -->
        <rect
          x="15" y="62"
          width="23" height="23"
          rx="9"
          fill="url(#botShell)"
        />

        <!-- Fingers -->
        <rect x="13" y="52" width="6" height="17" rx="3" fill="#C7D2FE" />
        <rect x="21" y="47" width="6" height="20" rx="3" fill="#E0E7FF" />
        <rect x="29" y="51" width="6" height="18" rx="3" fill="#C7D2FE" />
        <rect x="35" y="63" width="7" height="14" rx="3.5" fill="#A5B4FC" />

      </g>

      <!-- Headphones -->
      <rect
        x="25" y="35"
        width="17" height="30"
        rx="8"
        fill="url(#botEar)"
      />

      <rect
        x="105" y="35"
        width="17" height="30"
        rx="8"
        fill="url(#botEar)"
      />

      <!-- Robot head -->
      <rect
        x="32" y="13"
        width="83" height="72"
        rx="30"
        fill="url(#botShell)"
        stroke="#A5B4FC"
        stroke-width="1.2"
      />

      <!-- Indigo head accent -->
      <path
        d="M56 15 Q74 7 92 15 L86 24 H62 Z"
        fill="#818CF8"
      />

      <!-- Face screen -->
      <rect
        x="40" y="26"
        width="67" height="49"
        rx="20"
        fill="url(#botVisor)"
        stroke="#6366A5"
      />

      <!-- Animated eyes -->
      <g class="bot-eyes" fill="#A5B4FC">
        <rect x="53" y="41" width="10" height="14" rx="5" />
        <rect x="84" y="41" width="10" height="14" rx="5" />
      </g>

      <!-- Smile -->
      <path
        d="M65 60 Q74 69 83 60"
        stroke="#A5B4FC"
        stroke-width="3"
        stroke-linecap="round"
      />

      <!-- Headset microphone -->
      <path
        d="M111 59 Q112 80 86 80"
        stroke="#818CF8"
        stroke-width="4"
        stroke-linecap="round"
      />

      <rect
        x="78" y="76"
        width="13" height="7"
        rx="3.5"
        fill="#A5B4FC"
      />

    </svg>
  </div>
</template>

<style scoped>
.support-bot {
  width: 100%;
  height: 100%;
  animation: bot-float 3s ease-in-out infinite;
}

.support-bot svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

/* Floating animation */
@keyframes bot-float {
  0%, 100% {
    transform: translateY(0);
  }

  50% {
    transform: translateY(-4px);
  }
}

/* Eye blinking */
.bot-eyes {
  transform-box: fill-box;
  transform-origin: center;
  animation: bot-blink 4.5s infinite;
}

@keyframes bot-blink {
  0%, 44%, 49%, 100% {
    transform: scaleY(1);
  }

  46% {
    transform: scaleY(0.08);
  }
}

/* Waving hand */
.bot-hand {
  transform-box: view-box;
  transform-origin: 42px 99px;
  animation: bot-wave 3.5s ease-in-out infinite;
}

@keyframes bot-wave {
  0%, 100% {
    transform: rotate(0deg);
  }

  10% {
    transform: rotate(-18deg);
  }

  20% {
    transform: rotate(10deg);
  }

  30% {
    transform: rotate(-18deg);
  }

  40% {
    transform: rotate(10deg);
  }

  50%, 90% {
    transform: rotate(0deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .support-bot,
  .bot-eyes,
  .bot-hand {
    animation: none;
  }
}
</style>
