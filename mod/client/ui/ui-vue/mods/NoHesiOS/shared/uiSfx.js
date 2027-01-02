import { ref } from "vue"

const STORAGE_KEY = "nohesi_ui_sfx_enabled"
const SHARED_AUDIO_KEY = "__nohesiSharedAudio"
const MAX_CONCURRENT_VOICES = 4
const AUTO_SUSPEND_MS = 3000

function readInitialEnabled() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY)
    if (raw === "0" || raw === "false") return false
  } catch (_) {}
  return true
}

export const uiSfxEnabled = ref(readInitialEnabled())

let lastHoverAt = 0

function getSharedAudio() {
  if (typeof window === "undefined") return null
  const existing = window[SHARED_AUDIO_KEY]
  if (existing && existing.version === 1) {
    return existing
  }

  const bus = {
    version: 1,
    ctx: null,
    compressor: null,
    masterGain: null,
    activeVoices: 0,
    suspendTimer: null,
    maxVoices: MAX_CONCURRENT_VOICES,
    autoSuspendMs: AUTO_SUSPEND_MS,

    clearSuspendTimer() {
      if (this.suspendTimer !== null) {
        clearTimeout(this.suspendTimer)
        this.suspendTimer = null
      }
    },

    scheduleSuspend(delayMs = AUTO_SUSPEND_MS) {
      this.clearSuspendTimer()
      if (!this.ctx || this.ctx.state === "closed") return
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null
        if (!this.ctx || this.ctx.state !== "running") return
        if (this.activeVoices > 0) {
          this.scheduleSuspend(1500)
          return
        }
        try {
          const res = this.ctx.suspend()
          if (res && typeof res.catch === "function") {
            res.catch(() => {})
          }
        } catch (_) {
          // ignore suspend errors
        }
      }, delayMs)
    },

    ensure() {
      const Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) return null
      if (this.ctx && this.ctx.state === "closed") {
        this.ctx = null
        this.compressor = null
        this.masterGain = null
        this.activeVoices = 0
      }
      if (!this.ctx) {
        try {
          const ctx = new Ctx()
          const masterGain = ctx.createGain()
          masterGain.gain.setValueAtTime(0.85, ctx.currentTime)
          let compressor = null
          if (typeof ctx.createDynamicsCompressor === "function") {
            compressor = ctx.createDynamicsCompressor()
            compressor.threshold.setValueAtTime(-14, ctx.currentTime)
            compressor.knee.setValueAtTime(12, ctx.currentTime)
            compressor.ratio.setValueAtTime(6, ctx.currentTime)
            compressor.attack.setValueAtTime(0.003, ctx.currentTime)
            compressor.release.setValueAtTime(0.12, ctx.currentTime)
            masterGain.connect(compressor)
            compressor.connect(ctx.destination)
          } else {
            masterGain.connect(ctx.destination)
          }
          this.ctx = ctx
          this.masterGain = masterGain
          this.compressor = compressor
        } catch (_) {
          return null
        }
      }
      this.scheduleSuspend(AUTO_SUSPEND_MS)
      return { ctx: this.ctx, input: this.masterGain }
    },

    playTone({ freqStart, freqEnd, durationSec, gainPeak, type = "sine", delaySec = 0, filterFreq = 0 }) {
      const audio = this.ensure()
      if (!audio || !audio.ctx || !audio.input || audio.ctx.state === "closed") return false
      if (this.activeVoices >= this.maxVoices) return false

      const { ctx, input } = audio
      const startVoice = () => {
        if (!this.ctx || this.ctx !== ctx || ctx.state !== "running") return
        if (this.activeVoices >= this.maxVoices) return
        try {
          const dur = Math.max(0.01, Number(durationSec) || 0.04)
          const delay = Math.max(0, Number(delaySec) || 0)
          const t0 = ctx.currentTime + delay
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          let filter = null

          osc.type = type
          const fStart = Math.max(20, Number(freqStart) || 440)
          const fEnd = freqEnd !== undefined && freqEnd !== null ? Math.max(20, Number(freqEnd)) : fStart
          osc.frequency.setValueAtTime(fStart, t0)
          if (fEnd !== fStart) {
            osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur)
          }

          const peak = Math.max(0.0001, Math.min(0.6, Number(gainPeak) || 0.04))
          gain.gain.setValueAtTime(0.0001, t0)
          gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.008, dur * 0.25))
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)

          if (filterFreq > 0 && typeof ctx.createBiquadFilter === "function") {
            filter = ctx.createBiquadFilter()
            filter.type = "lowpass"
            filter.frequency.setValueAtTime(filterFreq, t0)
            osc.connect(filter)
            filter.connect(gain)
          } else {
            osc.connect(gain)
          }
          gain.connect(input)

          this.activeVoices += 1
          let released = false
          let fallbackTimer = null
          const release = () => {
            if (released) return
            released = true
            if (fallbackTimer !== null) {
              clearTimeout(fallbackTimer)
              fallbackTimer = null
            }
            this.activeVoices = Math.max(0, this.activeVoices - 1)
            try { osc.disconnect() } catch (_) {}
            try { if (filter) filter.disconnect() } catch (_) {}
            try { gain.disconnect() } catch (_) {}
            this.scheduleSuspend(AUTO_SUSPEND_MS)
          }

          osc.onended = release
          fallbackTimer = setTimeout(release, Math.ceil((delay + dur + 0.15) * 1000))
          osc.start(t0)
          osc.stop(t0 + dur + 0.012)
          this.scheduleSuspend(AUTO_SUSPEND_MS)
        } catch (_) {
          // ignore WebAudio voice errors in headless/CEF environments
        }
      }

      if (ctx.state === "suspended") {
        try {
          const p = ctx.resume()
          if (p && typeof p.then === "function") {
            p.then(startVoice).catch(() => {})
          }
        } catch (_) {}
        return true
      }

      startVoice()
      return true
    },

    reset() {
      this.clearSuspendTimer()
      this.activeVoices = 0
      const ctx = this.ctx
      this.ctx = null
      this.compressor = null
      this.masterGain = null
      if (ctx && typeof ctx.close === "function" && ctx.state !== "closed") {
        try {
          const res = ctx.close()
          if (res && typeof res.catch === "function") {
            res.catch(() => {})
          }
        } catch (_) {
          // ignore teardown audio close errors
        }
      }
    },
  }

  window[SHARED_AUDIO_KEY] = bus
  return bus
}

export function resetSharedAudio() {
  const bus = getSharedAudio()
  if (bus) {
    bus.reset()
  }
}

export function closeUiSfx() {
  resetSharedAudio()
}

function playTone(opts) {
  if (!uiSfxEnabled.value) return
  const bus = getSharedAudio()
  if (!bus) return
  bus.playTone(opts)
}

export function setUiSfxEnabled(enabled) {
  const next = Boolean(enabled)
  uiSfxEnabled.value = next
  try {
    window.localStorage?.setItem(STORAGE_KEY, next ? "1" : "0")
  } catch (_) {}
  if (next) {
    playUiConfirm()
  } else {
    const bus = getSharedAudio()
    if (bus) bus.scheduleSuspend(250)
  }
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
