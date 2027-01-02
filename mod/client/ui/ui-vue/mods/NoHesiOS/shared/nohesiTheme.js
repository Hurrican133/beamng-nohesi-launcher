// Global NoHesi OS Motorsport Minimalista AAA Theme Engine (v6.5.0)
// Skins BeamNG v0.41's Radial Menu, InfoBar, TopBar, BeamMP screens,
// Parts Selector (Ctrl+W), Controls/FFB, and all fallback modals in
// #090B0E / #0F1218 / #141821 carbon + #FFFFFF + #E11D48 racing crimson,
// and injects canonical Launcher v6.4 design tokens + shared Vue UI primitives
// (.nh-range, .nh-switch, .nh-top-sweep, .nh-gp-focus) with zero blur overhead.

const THEME_STYLE_ID = "nohesi-os-global-theme"

const THEME_CSS = `
/* 1. Canonical NoHesi OS v6.5 Design Tokens + BeamNG v0.41 Palette Override */
:root,
body,
#vue-app {
  /* Canonical Launcher v6.4 / NoHesi OS Matte Carbon Surface Hierarchy */
  --nh-floor: #090b0e;
  --nh-well: #0b0e13;
  --nh-well-deep: #0b0e14;
  --nh-modal: #0d1016;
  --nh-card: #0f1218;
  --nh-card-alt: #10141c;
  --nh-elevated: #141821;
  --nh-control: #151a24;
  --nh-hover: #1a2130;
  --nh-hover-strong: #1e2636;

  /* CTA & Precision Telemetry Accents */
  --nh-cta: #ffffff;
  --nh-cta-hover: #e2e8f0;
  --nh-crimson: #e11d48;
  --nh-crimson-dark: #be123c;
  --nh-emerald: #10b981;
  --nh-amber: #f59e0b;

  /* Hairline Borders */
  --nh-border: rgba(255, 255, 255, 0.08);
  --nh-border-default: rgba(255, 255, 255, 0.1);
  --nh-border-strong: rgba(255, 255, 255, 0.14);
  --nh-border-hover: rgba(255, 255, 255, 0.24);

  /* Text Hierarchy */
  --nh-text-heading: #ffffff;
  --nh-text-primary: #f4f6f8;
  --nh-text-secondary: #cbd5e1;
  --nh-text-muted: #94a3b8;
  --nh-text-kicker: #64748b;
  --nh-text-label: #8292a8;

  /* Typography & Motion Curve */
  --nh-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --nh-font: "Inter", "Segoe UI", Roboto, system-ui, -apple-system, Arial, sans-serif;
  --nh-mono: "JetBrains Mono", "Cascadia Mono", "Fira Code", Consolas, ui-monospace, monospace;

  /* BeamNG v0.41 Core Variable Overrides -> Carbon + Crimson */
  --bng-orange: #e11d48 !important;
  --bng-orange-50: #ffe4e6 !important;
  --bng-orange-100: #fecdd3 !important;
  --bng-orange-200: #fda4af !important;
  --bng-orange-300: #fb7185 !important;
  --bng-orange-400: #e11d48 !important;
  --bng-orange-b400: #e11d48 !important;
  --bng-orange-500: #e11d48 !important;
  --bng-orange-550: #be123c !important;
  --bng-orange-600: #be123c !important;
  --bng-orange-650: #9f1239 !important;
  --bng-orange-700: #9f1239 !important;
  --bng-orange-750: #881337 !important;
  --bng-orange-800: #4c0519 !important;
  --bng-orange-850: #3b0414 !important;
  --bng-orange-900: #29030e !important;

  --bng-orange-400-rgb: 225, 29, 72 !important;
  --bng-orange-b400-rgb: 225, 29, 72 !important;
  --bng-orange-500-rgb: 225, 29, 72 !important;
  --bng-orange-600-rgb: 190, 18, 60 !important;
  --bng-orange-700-rgb: 159, 18, 57 !important;
  --bng-gradient-orange: linear-gradient(90deg, #9f1239 0%, #e11d48 100%) !important;

  --bng-off-black: #090b0e !important;
  --bng-off-black-rgb: 9, 11, 14 !important;
  --bng-off-white: #f4f6f8 !important;
  --bng-off-white-brighter: #ffffff !important;

  --bng-cool-gray-900: #090b0e !important;
  --bng-cool-gray-900-rgb: 9, 11, 14 !important;
  --bng-cool-gray-850: #0c0f14 !important;
  --bng-cool-gray-850-rgb: 12, 15, 20 !important;
  --bng-cool-gray-800: #0f1218 !important;
  --bng-cool-gray-800-rgb: 15, 18, 24 !important;
  --bng-cool-gray-750: #141821 !important;
  --bng-cool-gray-750-rgb: 20, 24, 33 !important;
  --bng-cool-gray-700: #1c2230 !important;
  --bng-cool-gray-700-rgb: 28, 34, 48 !important;
  --bng-cool-gray-650: #262e40 !important;
  --bng-cool-gray-600: #334155 !important;
  --bng-cool-gray-500: #64748b !important;

  --bng-ter-blue-gray-900: #090b0e !important;
  --bng-ter-blue-gray-900-rgb: 9, 11, 14 !important;
  --bng-ter-blue-gray-850: #0d1117 !important;
  --bng-ter-blue-gray-850-rgb: 13, 17, 23 !important;
  --bng-ter-blue-gray-800: #11161f !important;
  --bng-ter-blue-gray-800-rgb: 17, 22, 31 !important;
  --bng-ter-blue-gray-750: #161d29 !important;
  --bng-ter-blue-gray-750-rgb: 22, 29, 41 !important;
  --bng-ter-blue-gray-700: #1d2636 !important;
  --bng-ter-blue-gray-700-rgb: 29, 38, 54 !important;
  --bng-ter-blue-gray-600: #293548 !important;
  --bng-ter-blue-gray-600-rgb: 41, 53, 72 !important;
}

/* Remove orange focus ring on legacy elements */
.focus-visible::before {
  border-color: #ffffff !important;
}

/* 2. Shared NoHesi OS UI Primitives (Unified across MainMenu, Loading, OS, Options & Tabs) */

/* Telemetry & typography helpers */
.nh-num {
  font-variant-numeric: tabular-nums;
}

.nh-mono {
  font-family: var(--nh-mono);
  font-variant-numeric: tabular-nums;
}

.nh-kicker {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  line-height: 1.2;
  color: var(--nh-text-kicker);
  text-transform: uppercase;
}

.nh-label {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.11em;
  line-height: 1.2;
  color: var(--nh-text-label);
  text-transform: uppercase;
}

.nh-card-surface {
  background-color: var(--nh-card);
  border: 1px solid var(--nh-border);
  border-radius: 8px;
}

/* Motorsport Range Slider (.nh-range) - crisp matte carbon track + crimson/white thumb */
input[type="range"].nh-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 6px;
  margin: 0;
  padding: 0;
  border-radius: 9999px;
  background: linear-gradient(
    to right,
    var(--nh-range-fill, #e11d48) 0%,
    var(--nh-range-fill, #e11d48) var(--nh-range-progress, var(--slider-progress, 0%)),
    #141821 var(--nh-range-progress, var(--slider-progress, 0%)),
    #141821 100%
  );
  border: 1px solid rgba(255, 255, 255, 0.1);
  outline: none;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color 140ms ease;
}

input[type="range"].nh-range:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.22);
}

input[type="range"].nh-range.is-white {
  --nh-range-fill: #ffffff;
}

input[type="range"].nh-range.is-crimson {
  --nh-range-fill: #e11d48;
}

input[type="range"].nh-range:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

input[type="range"].nh-range:focus-visible {
  outline: 2px solid #e11d48;
  outline-offset: 4px;
}

input[type="range"].nh-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 9999px;
  background: transparent;
}

input[type="range"].nh-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  margin-top: -5px;
  border-radius: 9999px;
  background-color: #ffffff;
  border: 2px solid #e11d48;
  cursor: pointer;
  transition: transform 140ms var(--nh-ease), background-color 140ms ease, border-color 140ms ease;
}

input[type="range"].nh-range:hover:not(:disabled)::-webkit-slider-thumb {
  transform: scale(1.14);
  background-color: #ffffff;
  border-color: #f43f5e;
}

input[type="range"].nh-range.is-crimson::-webkit-slider-thumb {
  background-color: #e11d48;
  border-color: #ffffff;
}

input[type="range"].nh-range.is-crimson:hover:not(:disabled)::-webkit-slider-thumb {
  background-color: #f43f5e;
  border-color: #ffffff;
}

input[type="range"].nh-range.is-white::-webkit-slider-thumb {
  background-color: #ffffff;
  border-color: #090b0e;
}

/* Unified Emerald Toggle Switch (.nh-switch) - #10B981 ON / #1E2636 OFF */
.nh-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 36px;
  height: 20px;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background-color: #1e2636;
  flex-shrink: 0;
  cursor: pointer;
  box-sizing: border-box;
  transition: background-color 150ms ease, border-color 150ms ease;
}

.nh-switch.is-on,
.nh-switch.is-active,
.nh-switch[aria-checked="true"] {
  background-color: #10b981;
  border-color: #10b981;
}

.nh-switch.is-crimson.is-on,
.nh-switch.is-crimson.is-active,
.nh-switch.is-crimson[aria-checked="true"] {
  background-color: #e11d48;
  border-color: #e11d48;
}

.nh-switch:disabled,
.nh-switch.is-disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.nh-switch-thumb,
.nh-switch:empty::after {
  content: "";
  display: block;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  background-color: #ffffff;
  transform: translate3d(2px, 0, 0);
  transition: transform 150ms var(--nh-ease);
  will-change: transform;
  pointer-events: none;
}

.nh-switch.is-on .nh-switch-thumb,
.nh-switch.is-active .nh-switch-thumb,
.nh-switch[aria-checked="true"] .nh-switch-thumb,
.nh-switch.is-on:empty::after,
.nh-switch.is-active:empty::after,
.nh-switch[aria-checked="true"]:empty::after {
  transform: translate3d(18px, 0, 0);
}

/* Signature 2px Crimson-to-White GPU Telemetry Sweep Line (.nh-top-sweep) */
@keyframes nhTopSweepIn {
  0% {
    opacity: 0.95;
    transform: scaleX(0);
  }
  65% {
    opacity: 0.85;
    transform: scaleX(1);
  }
  100% {
    opacity: 0.25;
    transform: scaleX(1);
  }
}

.nh-top-sweep {
  display: block;
  width: 100%;
  height: 2px;
  flex-shrink: 0;
  pointer-events: none;
  background: linear-gradient(
    90deg,
    rgba(225, 29, 72, 0) 0%,
    #e11d48 50%,
    rgba(255, 255, 255, 0.78) 100%
  );
  transform-origin: left center;
  will-change: transform, opacity;
  animation: nhTopSweepIn 340ms var(--nh-ease) both;
}

/* Unified Gamepad Focus Ring (.nh-gp-focus) - auto-inset inside clipped containers */
.nh-gp-focus {
  outline: 2px solid #e11d48 !important;
  outline-offset: 2px !important;
  border-color: rgba(255, 255, 255, 0.72) !important;
}

.nh-gp-focus.nh-gp-focus-inset,
.nh-gp-focus[data-gp-inset],
.nh-gp-clipped .nh-gp-focus,
[data-gp-inset] .nh-gp-focus,
.nh-dropdown-menu .nh-gp-focus,
.nho-dropdown-menu .nh-gp-focus,
[role="listbox"] .nh-gp-focus,
[role="tablist"] .nh-gp-focus,
.nh-map-strip .nh-gp-focus {
  outline: 2px solid #e11d48 !important;
  outline-offset: -2px !important;
}

input[type="range"].nh-gp-focus {
  outline: 2px solid #e11d48 !important;
  outline-offset: 4px !important;
}

@media (prefers-reduced-motion: reduce) {
  .nh-top-sweep {
    animation: none !important;
    opacity: 0.25;
    transform: scaleX(1);
  }
}

/* 3. NoHesi OS AAA Radial Menu Transformation (Zero Blur, Carbon + Crimson + White) */
.radial-menu-layout,
.radial-menu-layout::before,
.radial-menu-layout::after {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

.radial-menu-layout {
  background: radial-gradient(circle at center, rgba(9, 11, 14, 0.34) 0%, rgba(9, 11, 14, 0.72) 100%) !important;
}

.radial-menu {
  font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif !important;
}

.radial-menu .radial-title {
  font-size: 1.45em !important;
  font-weight: 700 !important;
  letter-spacing: 0.14em !important;
  text-transform: uppercase !important;
  color: #ffffff !important;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.85) !important;
}

.radial-menu .radial-breadcrumbs {
  font-size: 0.92em !important;
  font-weight: 500 !important;
  letter-spacing: 0.08em !important;
  text-transform: uppercase !important;
  color: #94a3b8 !important;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.9) !important;
}

.radial-menu .radial-plate .background-plate {
  background: rgba(9, 11, 14, 0.92) !important;
  border: 1px solid rgba(255, 255, 255, 0.09) !important;
  border-radius: 8px !important;
}

.radial-menu .radial-categories .radial-category {
  background-color: #0f1218 !important;
  border: 1px solid rgba(255, 255, 255, 0.09) !important;
  border-radius: 6px !important;
  transform: scale(0.92) !important;
  margin: 0.15rem 0.15rem !important;
  padding-bottom: 0.25rem !important;
}

.radial-menu .radial-categories .radial-category:hover {
  background-color: #161c26 !important;
  border-color: rgba(255, 255, 255, 0.28) !important;
}

.radial-menu .radial-categories .radial-category.selected {
  background-color: #18202c !important;
  transform: scale(1) !important;
  border: 1px solid rgba(255, 255, 255, 0.35) !important;
  border-bottom: 3px solid #e11d48 !important;
}

.radial-menu .radial-categories .radial-category .radial-category-label {
  font-size: 0.88em !important;
  font-weight: 600 !important;
  letter-spacing: 0.04em !important;
  color: #f4f6f8 !important;
}

.radial-menu .radial-tab-left,
.radial-menu .radial-tab-right {
  background-color: rgba(15, 18, 24, 0.92) !important;
  border: 1px solid rgba(255, 255, 255, 0.1) !important;
  border-radius: 6px !important;
}

.radial-menu .radial-tab-left:hover,
.radial-menu .radial-tab-right:hover {
  background-color: #1c2230 !important;
  border-color: rgba(255, 255, 255, 0.32) !important;
}

.radial-menu .radial-center-label {
  font-weight: 600 !important;
  letter-spacing: 0.02em !important;
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.85) !important;
}

.radial-menu .radial-description {
  background-color: rgba(12, 15, 20, 0.94) !important;
  border: 1px solid rgba(255, 255, 255, 0.1) !important;
  border-radius: 6px !important;
  color: #cbd5e1 !important;
  font-size: 0.92em !important;
}

/* 4. Clean TopBar, InfoBar & Vanilla Fallback Screens (Controls, BeamMP, Parts Selector) */
.info-bar,
.top-bar {
  background-color: rgba(9, 11, 14, 0.92) !important;
  border-color: rgba(255, 255, 255, 0.08) !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

.bng-card,
.bng-screen-header,
.options-container,
.options-view {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

/* 5. Sleek Frameless Minimap (BeamNG v0.41 Navigation Vue App) */
[data-app-name="navigation"].ui-app-host {
  overflow: visible !important;
}

[data-app-name="navigation"] .minimap-container-additional-info.top {
  display: none !important;
}

[data-app-name="navigation"] .minimap-container {
  background: rgba(7, 9, 13, 0.58) !important;
  border: 1.5px solid rgba(255, 255, 255, 0.18) !important;
  box-sizing: border-box !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

[data-app-name="navigation"] .minimap-container-additional-info.bottom {
  background: rgba(7, 9, 13, 0.82) !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-left: 2px solid #e11d48 !important;
  border-radius: 6px !important;
  color: #f4f6f8 !important;
  font-family: "Inter", "Segoe UI", Roboto, Arial, sans-serif !important;
  font-variant-numeric: tabular-nums !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

[data-app-name="navigation"] .minimap-container-additional-info.bottom:empty {
  display: none !important;
}
`

export function installNoHesiGlobalTheme() {
  if (typeof document === "undefined" || !document.head) return
  let el = document.getElementById(THEME_STYLE_ID)
  if (!el) {
    el = document.createElement("style")
    el.id = THEME_STYLE_ID
    document.head.appendChild(el)
  }
  el.textContent = THEME_CSS
}

export function uninstallNoHesiGlobalTheme() {
  if (typeof document === "undefined") return
  const el = document.getElementById(THEME_STYLE_ID)
  if (el && el.parentNode) {
    el.parentNode.removeChild(el)
  }
}
