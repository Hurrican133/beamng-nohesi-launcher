<template>
  <div class="nh-speedo" :class="['aura-' + gauge.auraClass, { 'is-redline': gauge.isRedline }]">
    <div class="nh-speedo-shell">
      <svg class="nh-speedo-svg" viewBox="0 0 240 240">
        <defs>
          <linearGradient :id="gradId" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#00E5FF" />
            <stop offset="58%" stop-color="#A855F7" />
            <stop offset="100%" stop-color="#FF2E55" />
          </linearGradient>
        </defs>

        <circle class="nh-inner-ring" cx="120" cy="120" r="78" />

        <g transform="rotate(150 120 120)">
          <circle
            class="nh-arc-track"
            cx="120"
            cy="120"
            r="94"
            :stroke-dasharray="arcTrackDash"
          />
          <circle
            class="nh-arc-redline"
            cx="120"
            cy="120"
            r="94"
            :stroke-dasharray="redlineDash"
            :stroke-dashoffset="redlineOffset"
          />
          <circle
            class="nh-arc-active"
            cx="120"
            cy="120"
            r="94"
            :style="{ stroke: `url(#${gradId})` }"
            :stroke-dasharray="arcTrackDash"
            :stroke-dashoffset="gauge.arcDashOffset"
          />
        </g>
      </svg>

      <div class="nh-center-readout">
        <span class="nh-brand-mini">NOHESI</span>
        <span class="nh-speed-big">{{ gauge.speedKmh }}</span>
        <span class="nh-speed-lbl">KM/H</span>
        <div class="nh-gear-row">
          <span class="nh-gear-badge">{{ gauge.gear }}</span>
          <span class="nh-rpm-mini">{{ gauge.rpmText }}<span>RPM</span></span>
        </div>
      </div>

      <div class="nh-bars-dock">
        <div class="nh-bar-line">
          <span class="nh-bar-k">THR</span>
          <div class="nh-bar-track">
            <div class="nh-bar-fill nh-fill-thr" :style="{ width: gauge.throttlePct + '%' }"></div>
          </div>
        </div>
        <div class="nh-bar-line">
          <span class="nh-bar-k">BRK</span>
          <div class="nh-bar-track">
            <div class="nh-bar-fill nh-fill-brk" :style="{ width: gauge.brakePct + '%' }"></div>
          </div>
        </div>
        <div v-if="gauge.hasTurbo" class="nh-bar-line">
          <span class="nh-bar-k">BST</span>
          <div class="nh-bar-track">
            <div class="nh-bar-fill nh-fill-bst" :style="{ width: gauge.turboPct + '%' }"></div>
          </div>
          <span class="nh-boost-val">{{ gauge.turboBarText }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref } from "vue"
import { useStreams } from "@/services/events"

const RADIUS = 94
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const SWEEP_FRACTION = 240 / 360
const ARC_LEN = CIRCUMFERENCE * SWEEP_FRACTION
const PSI_PER_BAR = 14.5038
const gradId = `nhSpeedoGrad-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const arcTrackDash = `${ARC_LEN.toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`
const redlineDash = ref(`${(ARC_LEN * 0.14).toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`)
const redlineOffset = ref((-ARC_LEN * 0.86).toFixed(2))

const gauge = reactive({
  speedKmh: 0,
  rpm: 0,
  rpmText: "0",
  maxRpm: 8000,
  redline: 7000,
  gear: "N",
  throttlePct: 0,
  brakePct: 0,
  hasTurbo: false,
  turboBar: 0,
  turboBarText: "0.00",
  turboPct: 0,
  auraClass: "normal",
  isRedline: false,
  arcDashOffset: ARC_LEN.toFixed(2),
})

function safeNum(val, fallback) {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback
}

function clamp(val, minVal, maxVal) {
  if (!Number.isFinite(val)) return minVal
  if (val < minVal) return minVal
  if (val > maxVal) return maxVal
  return val
}

function formatGear(electrics, engineInfo) {
  let raw = null
  if (electrics && electrics.gear !== undefined && electrics.gear !== null && electrics.gear !== "") {
    raw = electrics.gear
  } else if (engineInfo && engineInfo[5] !== undefined && engineInfo[5] !== null && engineInfo[5] !== "") {
    raw = engineInfo[5]
  }

  if (raw !== null) {
    if (typeof raw === "number" && Number.isFinite(raw)) {
      if (raw < 0) return "R"
      if (raw === 0) return "N"
      return String(Math.floor(raw))
    }
    const str = String(raw).trim().toUpperCase()
    if (str === "-1") return "R"
    if (str === "0") return "N"
    if (str !== "") return str.slice(0, 3)
  }

  let idx = safeNum(electrics && electrics.gearIndex, NaN)
  if (!Number.isFinite(idx) && engineInfo) {
    idx = safeNum(engineInfo[16], 0)
  }
  if (!Number.isFinite(idx)) return "N"
  if (idx < 0) return "R"
  if (idx === 0) return "N"
  return String(Math.floor(idx))
}

useStreams(["electrics", "engineInfo"], streams => {
  if (!streams || typeof streams !== "object") return

  const e = streams.electrics && typeof streams.electrics === "object" ? streams.electrics : null
  const eng = Array.isArray(streams.engineInfo) ? streams.engineInfo : null
  if (!e && !eng) return

  let rawMaxRpm = eng ? safeNum(eng[1], NaN) : NaN
  if (!Number.isFinite(rawMaxRpm) || rawMaxRpm < 1500) {
    rawMaxRpm = e ? safeNum(e.maxrpm, NaN) : NaN
  }
  const maxRpm = clamp(Number.isFinite(rawMaxRpm) ? rawMaxRpm : 8000, 2000, 18000)

  const rawShiftUp = eng ? safeNum(eng[2], NaN) : NaN
  const redline = Number.isFinite(rawShiftUp) && rawShiftUp > 1000 && rawShiftUp < maxRpm
    ? rawShiftUp
    : Math.round(maxRpm * 0.87)

  let rawRpm = e ? safeNum(e.rpmTacho, NaN) : NaN
  if (!Number.isFinite(rawRpm) && e) rawRpm = safeNum(e.rpm, NaN)
  if (!Number.isFinite(rawRpm) && eng) rawRpm = safeNum(eng[4], 0)
  const rpm = clamp(Number.isFinite(rawRpm) ? rawRpm : 0, 0, maxRpm * 1.05)
  const rpmRatio = clamp(rpm / maxRpm, 0, 1)

  const redlineFrac = clamp(1 - redline / maxRpm, 0.08, 0.25)
  const redlineLen = ARC_LEN * redlineFrac
  const redlineStart = ARC_LEN - redlineLen

  let rawSpeedMs = e ? safeNum(e.wheelspeed, NaN) : NaN
  if (!Number.isFinite(rawSpeedMs) && e) rawSpeedMs = safeNum(e.airspeed, NaN)
  if (!Number.isFinite(rawSpeedMs) && eng) rawSpeedMs = safeNum(eng[10], 0)
  const speedKmh = Math.round(Math.abs(Number.isFinite(rawSpeedMs) ? rawSpeedMs : 0) * 3.6)

  const rawBoostPsi = e ? safeNum(e.turboBoost, NaN) : NaN
  const rawMaxPsi = e ? safeNum(e.boostMax, NaN) : NaN
  const hasTurbo =
    (Number.isFinite(rawMaxPsi) && rawMaxPsi > 0.5) ||
    (Number.isFinite(rawBoostPsi) && Math.abs(rawBoostPsi) > 0.05)
  let turboBar = 0
  let turboPct = 0
  if (hasTurbo) {
    const boostPsi = Number.isFinite(rawBoostPsi) ? rawBoostPsi : 0
    turboBar = boostPsi / PSI_PER_BAR
    const maxBar = Number.isFinite(rawMaxPsi) && rawMaxPsi > 2 ? rawMaxPsi / PSI_PER_BAR : 2.0
    turboPct = Math.round(clamp(Math.max(0, turboBar) / Math.max(0.5, maxBar), 0, 1) * 100)
  }

  const dashOffset = ARC_LEN * (1 - rpmRatio)

  gauge.speedKmh = speedKmh
  gauge.rpm = Math.round(rpm)
  gauge.rpmText = String(Math.round(rpm))
  gauge.maxRpm = Math.round(maxRpm)
  gauge.redline = Math.round(redline)
  gauge.gear = formatGear(e, eng)
  gauge.throttlePct = Math.round(clamp(e ? safeNum(e.throttle, 0) : 0, 0, 1) * 100)
  gauge.brakePct = Math.round(clamp(e ? safeNum(e.brake, 0) : 0, 0, 1) * 100)
  gauge.hasTurbo = hasTurbo
  gauge.turboBar = turboBar
  gauge.turboBarText = turboBar.toFixed(2)
  gauge.turboPct = turboPct
  gauge.auraClass = speedKmh >= 200 ? "demon" : speedKmh >= 80 ? "active" : "normal"
  gauge.isRedline = rpm >= redline
  gauge.arcDashOffset = (Number.isFinite(dashOffset) ? dashOffset : ARC_LEN).toFixed(2)
  redlineDash.value = `${redlineLen.toFixed(2)} ${CIRCUMFERENCE.toFixed(2)}`
  redlineOffset.value = (-redlineStart).toFixed(2)
})
</script>

<style scoped>
.nh-speedo {
  width: 100%;
  height: 100%;
  padding: 2%;
  box-sizing: border-box;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  container-type: size;
  font-family: 'Segoe UI', Roboto, Arial, sans-serif;
  color: #EDF3FF;
  user-select: none;
  pointer-events: none;
}

@keyframes nhSpeedoRedline {
  0%, 100% { filter: drop-shadow(0 0 8px rgba(255, 46, 85, 0.7)); }
  50% { filter: drop-shadow(0 0 18px rgba(255, 46, 85, 1)); }
}

.nh-speedo-shell {
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  max-width: 100cqmin;
  max-height: 100cqmin;
  aspect-ratio: 1 / 1;
  box-sizing: border-box;
  container-type: size;
  border-radius: 50%;
  position: relative;
  background: radial-gradient(circle at 50% 42%, rgba(16, 22, 36, 0.92) 0%, rgba(7, 10, 18, 0.94) 68%, rgba(5, 7, 13, 0.96) 100%);
  border: 1.5px solid rgba(0, 229, 255, 0.22);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.7), inset 0 0 24px rgba(0, 229, 255, 0.08);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.nh-speedo.aura-active .nh-speedo-shell {
  border-color: rgba(0, 229, 255, 0.58);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.72), 0 0 22px rgba(0, 229, 255, 0.26), inset 0 0 26px rgba(0, 229, 255, 0.14);
}

.nh-speedo.aura-demon .nh-speedo-shell {
  border-color: rgba(255, 46, 85, 0.8);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.75), 0 0 28px rgba(168, 85, 247, 0.45), inset 0 0 30px rgba(255, 46, 85, 0.2);
}

.nh-speedo.is-redline .nh-speedo-svg {
  animation: nhSpeedoRedline 0.45s ease-in-out infinite;
}

.nh-speedo-svg {
  width: 100%;
  height: 100%;
  display: block;
}

.nh-arc-track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.09);
  stroke-width: 12;
  stroke-linecap: round;
}

.nh-arc-redline {
  fill: none;
  stroke: rgba(255, 46, 85, 0.36);
  stroke-width: 12;
  stroke-linecap: butt;
}

.nh-arc-active {
  fill: none;
  stroke-width: 12;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.045s linear;
}

.nh-inner-ring {
  fill: none;
  stroke: rgba(255, 255, 255, 0.06);
  stroke-width: 1;
  stroke-dasharray: 3 7;
}

.nh-center-readout {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding-top: 10px;
  padding-top: 4.17cqmin;
}

.nh-brand-mini {
  font-size: 8px;
  font-size: 3.33cqmin;
  font-weight: 900;
  letter-spacing: 2px;
  letter-spacing: 0.83cqmin;
  color: rgba(0, 229, 255, 0.72);
  margin-bottom: 2px;
  margin-bottom: 0.83cqmin;
}

.nh-speed-big {
  font-size: 50px;
  font-size: 20.83cqmin;
  line-height: 0.94;
  font-weight: 900;
  letter-spacing: -1.5px;
  letter-spacing: -0.625cqmin;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
  text-shadow: 0 0 18px rgba(0, 229, 255, 0.35);
}

.nh-speedo.aura-demon .nh-speed-big {
  color: #FFF0F5;
  text-shadow: 0 0 22px rgba(255, 46, 85, 0.75);
}

.nh-speed-lbl {
  font-size: 9px;
  font-size: 3.75cqmin;
  font-weight: 800;
  letter-spacing: 2px;
  letter-spacing: 0.83cqmin;
  color: #7E8FA9;
  margin-top: 2px;
  margin-top: 0.83cqmin;
}

.nh-gear-row {
  display: flex;
  align-items: center;
  gap: 8px;
  gap: 3.33cqmin;
  margin-top: 6px;
  margin-top: 2.5cqmin;
}

.nh-gear-badge {
  min-width: 28px;
  min-width: 11.67cqmin;
  height: 24px;
  height: 10cqmin;
  padding: 0 7px;
  padding: 0 2.92cqmin;
  border-radius: 6px;
  border-radius: 2.5cqmin;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  font-size: 6.25cqmin;
  font-weight: 900;
  font-family: Consolas, 'Courier New', monospace;
  background: rgba(0, 229, 255, 0.14);
  border: 1px solid rgba(0, 229, 255, 0.65);
  color: #00E5FF;
  box-shadow: 0 0 12px rgba(0, 229, 255, 0.25);
}

.nh-speedo.is-redline .nh-gear-badge {
  background: rgba(255, 46, 85, 0.25);
  border-color: #FF2E55;
  color: #FFE4EB;
  box-shadow: 0 0 14px rgba(255, 46, 85, 0.6);
}

.nh-rpm-mini {
  font-size: 10px;
  font-size: 4.17cqmin;
  font-weight: 700;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #94A3B8;
}

.nh-rpm-mini span {
  font-size: 8px;
  font-size: 3.33cqmin;
  color: #64748B;
  margin-left: 2px;
  margin-left: 0.83cqmin;
}

.nh-bars-dock {
  position: absolute;
  bottom: 22px;
  bottom: 9.17cqmin;
  left: 50%;
  transform: translateX(-50%);
  width: 124px;
  width: 51.67cqmin;
  display: flex;
  flex-direction: column;
  gap: 4px;
  gap: 1.67cqmin;
}

.nh-bar-line {
  display: flex;
  align-items: center;
  gap: 5px;
  gap: 2.08cqmin;
}

.nh-bar-k {
  width: 22px;
  width: 9.17cqmin;
  font-size: 7.5px;
  font-size: 3.125cqmin;
  font-weight: 800;
  letter-spacing: 0.5px;
  letter-spacing: 0.21cqmin;
  color: #7E8FA9;
  text-align: right;
}

.nh-bar-track {
  flex: 1;
  height: 4px;
  height: 1.67cqmin;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.09);
  overflow: hidden;
}

.nh-bar-fill {
  height: 100%;
  border-radius: 99px;
  transition: width 0.05s linear;
}

.nh-fill-thr {
  background: linear-gradient(90deg, #00E5FF, #10B981);
  box-shadow: 0 0 6px rgba(0, 229, 255, 0.65);
}

.nh-fill-brk {
  background: linear-gradient(90deg, #F59E0B, #FF2E55);
  box-shadow: 0 0 6px rgba(255, 46, 85, 0.65);
}

.nh-fill-bst {
  background: linear-gradient(90deg, #A855F7, #00E5FF);
  box-shadow: 0 0 6px rgba(168, 85, 247, 0.7);
}

.nh-boost-val {
  font-size: 7.5px;
  font-size: 3.125cqmin;
  font-family: Consolas, 'Courier New', monospace;
  color: #C084FC;
  min-width: 26px;
  min-width: 10.83cqmin;
  text-align: right;
}
</style>
