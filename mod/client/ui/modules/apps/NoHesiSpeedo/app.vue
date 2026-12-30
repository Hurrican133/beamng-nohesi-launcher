<template>
  <div class="nhc-root" :class="{ 'is-redline': gauge.isRedline, 'is-highspeed': gauge.speedKmh >= 200 }">
    <div class="nhc-plate">
      <!-- Top Segmented LED RPM Rev-Bar (GT7 / AC EVO style) -->
      <div class="nhc-rpm-section">
        <div class="nhc-led-strip">
          <span
            v-for="seg in segments"
            :key="seg.idx"
            class="nhc-led"
            :class="[seg.zone, { 'is-lit': seg.idx <= litCount }]"
          ></span>
        </div>
        <div class="nhc-rpm-scale">
          <div class="nhc-ticks">
            <span v-for="t in rpmTicks" :key="t">{{ t }}</span>
          </div>
          <span class="nhc-rpm-readout">{{ gauge.rpmText }} <em>RPM</em></span>
        </div>
      </div>

      <!-- Main Digital Cluster Row: Gear + Speed + Vertical Pedals -->
      <div class="nhc-main-row">
        <div class="nhc-gear-box" :class="{ 'is-shift': gauge.isRedline }">
          <span class="nhc-gear-lbl">GEAR</span>
          <span class="nhc-gear-val">{{ gauge.gear }}</span>
        </div>

        <div class="nhc-speed-block">
          <span class="nhc-speed-val">{{ gauge.speedKmh }}</span>
          <span class="nhc-speed-unit">KM/H</span>
        </div>

        <div class="nhc-pedals">
          <div class="nhc-pedal-col">
            <div class="nhc-pedal-track">
              <div class="nhc-pedal-fill nhc-fill-brk" :style="{ height: gauge.brakePct + '%' }"></div>
            </div>
            <span class="nhc-pedal-lbl">B</span>
          </div>
          <div class="nhc-pedal-col">
            <div class="nhc-pedal-track">
              <div class="nhc-pedal-fill nhc-fill-thr" :style="{ height: gauge.throttlePct + '%' }"></div>
            </div>
            <span class="nhc-pedal-lbl">T</span>
          </div>
        </div>
      </div>

      <!-- Conditional Slim Turbo Boost Telemetry (Turbo cars only) -->
      <div v-if="gauge.hasTurbo" class="nhc-turbo-row">
        <span class="nhc-turbo-lbl">BOOST</span>
        <div class="nhc-turbo-track">
          <div
            class="nhc-turbo-fill"
            :class="{ 'is-overboost': gauge.turboPct >= 82 }"
            :style="{ width: gauge.turboPct + '%' }"
          ></div>
        </div>
        <span class="nhc-turbo-val">{{ gauge.turboBarText }} <em>BAR</em></span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive } from "vue"
import { useStreams } from "@/services/events"

const SEGMENT_COUNT = 28
const PSI_PER_BAR = 14.5038

const gauge = reactive({
  speedKmh: 0,
  rpm: 0,
  rpmText: "0",
  maxRpm: 8000,
  redline: 7000,
  rpmRatio: 0,
  redlineRatio: 0.87,
  gear: "N",
  throttlePct: 0,
  brakePct: 0,
  hasTurbo: false,
  turboBarText: "0.00",
  turboPct: 0,
  isRedline: false,
})

const segments = computed(() => {
  const redIdx = Math.max(20, Math.min(SEGMENT_COUNT - 2, Math.round(gauge.redlineRatio * SEGMENT_COUNT)))
  const warnIdx = Math.max(14, redIdx - 4)
  const list = []
  for (let i = 1; i <= SEGMENT_COUNT; i++) {
    let zone = "zone-base"
    if (i >= redIdx) zone = "zone-red"
    else if (i >= warnIdx) zone = "zone-amber"
    list.push({ idx: i, zone })
  }
  return list
})

const litCount = computed(() => {
  if (gauge.rpmRatio <= 0.01) return 0
  return Math.max(1, Math.min(SEGMENT_COUNT, Math.round(gauge.rpmRatio * SEGMENT_COUNT)))
})

const rpmTicks = computed(() => {
  const maxK = Math.max(4, Math.min(18, Math.round(gauge.maxRpm / 1000)))
  const step = maxK > 10 ? 2 : 1
  const out = []
  for (let k = 0; k <= maxK; k += step) {
    out.push(k)
  }
  if (out[out.length - 1] !== maxK) out.push(maxK)
  return out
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
    if (str !== "") return str.slice(0, 2)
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
    : Math.round(maxRpm * 0.86)

  let rawRpm = e ? safeNum(e.rpmTacho, NaN) : NaN
  if (!Number.isFinite(rawRpm) && e) rawRpm = safeNum(e.rpm, NaN)
  if (!Number.isFinite(rawRpm) && eng) rawRpm = safeNum(eng[4], 0)
  const rpm = clamp(Number.isFinite(rawRpm) ? rawRpm : 0, 0, maxRpm * 1.04)

  let rawSpeedMs = e ? safeNum(e.wheelspeed, NaN) : NaN
  if (!Number.isFinite(rawSpeedMs) && e) rawSpeedMs = safeNum(e.airspeed, NaN)
  if (!Number.isFinite(rawSpeedMs) && eng) rawSpeedMs = safeNum(eng[10], 0)
  const speedKmh = Math.round(Math.abs(Number.isFinite(rawSpeedMs) ? rawSpeedMs : 0) * 3.6)

  const rawBoostPsi = e ? safeNum(e.turboBoost, NaN) : NaN
  const rawMaxPsi = e ? safeNum(e.boostMax, NaN) : NaN
  const hasTurbo = (Number.isFinite(rawMaxPsi) && rawMaxPsi > 1.0)
    || (Number.isFinite(rawBoostPsi) && rawBoostPsi > 0.15)
  let turboBar = 0
  let turboPct = 0
  if (hasTurbo) {
    turboBar = Number.isFinite(rawBoostPsi) ? rawBoostPsi / PSI_PER_BAR : 0
    const maxBar = Number.isFinite(rawMaxPsi) && rawMaxPsi > 2 ? rawMaxPsi / PSI_PER_BAR : 2.0
    turboPct = Math.round(clamp(Math.max(0, turboBar) / Math.max(0.5, maxBar), 0, 1) * 100)
  }

  gauge.speedKmh = speedKmh
  gauge.rpm = Math.round(rpm)
  gauge.rpmText = String(Math.round(rpm)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  gauge.maxRpm = Math.round(maxRpm)
  gauge.redline = Math.round(redline)
  gauge.rpmRatio = clamp(rpm / maxRpm, 0, 1)
  gauge.redlineRatio = clamp(redline / maxRpm, 0.72, 0.94)
  gauge.gear = formatGear(e, eng)
  gauge.throttlePct = Math.round(clamp(e ? safeNum(e.throttle, 0) : 0, 0, 1) * 100)
  gauge.brakePct = Math.round(clamp(e ? safeNum(e.brake, 0) : 0, 0, 1) * 100)
  gauge.hasTurbo = hasTurbo
  gauge.turboBarText = (turboBar >= 0 ? "+" : "") + turboBar.toFixed(2)
  gauge.turboPct = turboPct
  gauge.isRedline = rpm >= redline
})
</script>

<style scoped>
.nhc-root {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  font-family: 'Segoe UI', Inter, Roboto, Arial, sans-serif;
  color: #F4F6F8;
  user-select: none;
  pointer-events: none;
  contain: layout style paint;
}

@keyframes nhcShiftFlash {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

.nhc-plate {
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px 11px 14px;
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(11, 13, 18, 0.86) 0%, rgba(8, 10, 14, 0.92) 100%);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-left: 2px solid rgba(255, 255, 255, 0.22);
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.14s ease;
}

.nhc-root.is-redline .nhc-plate {
  border-left-color: #E11D48;
  border-color: rgba(225, 29, 72, 0.45);
}

/* Top Segmented LED RPM Bar */
.nhc-rpm-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nhc-led-strip {
  display: grid;
  grid-template-columns: repeat(28, 1fr);
  gap: 2px;
  height: 11px;
  padding: 0 2px;
}

.nhc-led {
  height: 100%;
  border-radius: 1px;
  transform: skewX(-14deg);
  background: rgba(255, 255, 255, 0.08);
}

.nhc-led.zone-red {
  background: rgba(225, 29, 72, 0.18);
}

.nhc-led.is-lit.zone-base {
  background: #F4F6F8;
}

.nhc-led.is-lit.zone-amber {
  background: #F59E0B;
}

.nhc-led.is-lit.zone-red {
  background: #E11D48;
}

.nhc-root.is-redline .nhc-led.is-lit.zone-red {
  animation: nhcShiftFlash 0.24s step-end infinite;
}

.nhc-rpm-scale {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 1px;
}

.nhc-ticks {
  flex: 1;
  display: flex;
  justify-content: space-between;
  font-size: 9px;
  font-weight: 600;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #64748B;
}

.nhc-rpm-readout {
  font-size: 10px;
  font-weight: 700;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #94A3B8;
  white-space: nowrap;
}

.nhc-rpm-readout em {
  font-style: normal;
  font-size: 8px;
  letter-spacing: 0.08em;
  color: #64748B;
}

/* Main Telemetry Row */
.nhc-main-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.nhc-gear-box {
  width: 52px;
  height: 54px;
  border-radius: 6px;
  background: #141821;
  border: 1px solid rgba(255, 255, 255, 0.12);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color 0.12s ease, border-color 0.12s ease;
}

.nhc-gear-box.is-shift {
  background: #E11D48;
  border-color: #FB7185;
}

.nhc-gear-lbl {
  font-size: 7.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #64748B;
  line-height: 1;
  margin-bottom: 2px;
}

.nhc-gear-box.is-shift .nhc-gear-lbl {
  color: rgba(255, 255, 255, 0.85);
}

.nhc-gear-val {
  font-size: 30px;
  line-height: 1;
  font-weight: 900;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
}

.nhc-speed-block {
  flex: 1;
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  padding-right: 4px;
}

.nhc-speed-val {
  font-size: 52px;
  line-height: 0.9;
  font-weight: 800;
  letter-spacing: -2px;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #FFFFFF;
}

.nhc-root.is-highspeed .nhc-speed-val {
  color: #F8FAFC;
}

.nhc-speed-unit {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748B;
}

/* Vertical GT7-Style Pedal Bars */
.nhc-pedals {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding-left: 10px;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.nhc-pedal-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.nhc-pedal-track {
  width: 6px;
  height: 44px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.09);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}

.nhc-pedal-fill {
  width: 100%;
  border-radius: 2px;
  transition: height 0.04s linear;
}

.nhc-fill-brk {
  background: #E11D48;
}

.nhc-fill-thr {
  background: #22C55E;
}

.nhc-pedal-lbl {
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #64748B;
  line-height: 1;
}

/* Conditional Slim Turbo Strip */
.nhc-turbo-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.nhc-turbo-lbl {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #64748B;
  flex-shrink: 0;
}

.nhc-turbo-track {
  flex: 1;
  height: 3px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.09);
  overflow: hidden;
}

.nhc-turbo-fill {
  height: 100%;
  background: #E2E8F0;
  transition: width 0.05s linear;
}

.nhc-turbo-fill.is-overboost {
  background: #E11D48;
}

.nhc-turbo-val {
  font-size: 10px;
  font-weight: 700;
  font-family: Consolas, 'Courier New', monospace;
  font-variant-numeric: tabular-nums;
  color: #CBD5E1;
  min-width: 58px;
  text-align: right;
}

.nhc-turbo-val em {
  font-style: normal;
  font-size: 8px;
  color: #64748B;
}
</style>
