// Global NoHesi OS Motorsport Minimalista AAA Theme Engine
// Skins BeamNG v0.41's Radial Menu, InfoBar, TopBar, BeamMP screens,
// Parts Selector (Ctrl+W), Controls/FFB, and all fallback modals in
// #090B0E / #0F1218 / #141821 carbon + #FFFFFF + #E11D48 racing crimson
// with zero backdrop-filter blur overhead.

const THEME_STYLE_ID = "nohesi-os-global-theme"

const THEME_CSS = `
/* 1. Core BeamNG v0.41 Palette Override -> NoHesi OS AAA Carbon + Crimson */
:root,
body,
#vue-app {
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

/* 2. NoHesi OS AAA Radial Menu Transformation (Zero Blur, Carbon + Crimson + White) */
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
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45) !important;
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
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.6) !important;
}

/* 3. Clean TopBar, InfoBar & Vanilla Fallback Screens (Controls, BeamMP, Parts Selector) */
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

/* 4. Sleek Frameless Minimap (BeamNG v0.41 Navigation Vue App) */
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
