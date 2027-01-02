import { ref } from "vue"

const STORAGE_KEY = "nohesi_ui_sfx_enabled"

function readInitialEnabled() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY)
    if (raw === "0" || raw === "false") return false
  } catch (_) {}
  return true
}

export const uiSfxEnabled = ref(readInitialEnabled())

let audioCtx = null
let lastHoverAt = 0

function getAudioContext() {
  if (!uiSfxEnabled.value || typeof window === "undefined") return null
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  if (audioCtx && audioCtx.state === "closed") {
    audioCtx = null
  }
  if (!audioCtx) {
    try {
      audioCtx = new Ctx()
    } catch (_) {
      return null
    }
  }
  if (audioCtx.state === "suspended") {
    try {
      audioCtx.resume().catch(() => {})
    } catch (_) {}
  }
  return audioCtx
}

export function closeUiSfx() {
  if (!audioCtx) return
  const ctx = audioCtx
  audioCtx = null
  try {
    if (typeof ctx.close === "function" && ctx.state !== "closed") {
      const res = ctx.close()
      if (res && typeof res.catch === "function") {
        res.catch(() => {})
      }
    }
  } catch (_) {
    // ignore teardown audio close errors
  }
}

function playTone({ freqStart, freqEnd, durationSec, gainPeak, type = "sine", delaySec = 0 }) {
  const ctx = getAudioContext()
  if (!ctx || ctx.state === "suspended" || ctx.state === "closed") return
  try {
    const now = ctx.currentTime + delaySec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freqStart, now)
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.005, durationSec * 0.25))
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.005)
  } catch (_) {
    // ignore audio errors in headless/CEF environments
  }
}

export function setUiSfxEnabled(enabled) {
  const next = Boolean(enabled)
  uiSfxEnabled.value = next
  try {
    window.localStorage?.setItem(STORAGE_KEY, next ? "1" : "0")
  } catch (_) {}
  if (next) playUiConfirm()
}

export function toggleUiSfx() {
  setUiSfxEnabled(!uiSfxEnabled.value)
  return uiSfxEnabled.value
}

export function playUiHover() {
  const now = performance.now()
  if (now - lastHoverAt < 45) return
  lastHoverAt = now
  playTone({ freqStart: 920, freqEnd: 680, durationSec: 0.018, gainPeak: 0.022, type: "triangle" })
}

export function playUiTab() {
  playTone({ freqStart: 540, freqEnd: 820, durationSec: 0.032, gainPeak: 0.042, type: "triangle" })
}

export function playUiConfirm() {
  playTone({ freqStart: 640, freqEnd: 960, durationSec: 0.036, gainPeak: 0.048, type: "sine" })
  playTone({ freqStart: 960, freqEnd: 1180, durationSec: 0.032, gainPeak: 0.028, type: "sine", delaySec: 0.02 })
}

export function playUiBack() {
  playTone({ freqStart: 520, freqEnd: 320, durationSec: 0.038, gainPeak: 0.042, type: "triangle" })
}

export function playUiOpen() {
  playTone({ freqStart: 420, freqEnd: 640, durationSec: 0.045, gainPeak: 0.038, type: "sine" })
  playTone({ freqStart: 640, freqEnd: 880, durationSec: 0.055, gainPeak: 0.032, type: "sine", delaySec: 0.032 })
}
