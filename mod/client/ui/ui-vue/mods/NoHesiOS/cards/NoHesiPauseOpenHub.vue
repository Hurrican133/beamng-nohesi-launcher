<template>
  <div class="nh-pause-redirect">
    <span class="nh-pause-accent" aria-hidden="true" />
    <span>A abrir NoHesi OS...</span>
  </div>
</template>

<script setup>
import { onMounted } from "vue"
import { useBridge } from "@/bridge"
import { NOHESI_HUB_ROUTE } from "../shared/constants.js"

const { lua } = useBridge()

onMounted(async () => {
  try {
    await lua.extensions.ui_router.navigate(NOHESI_HUB_ROUTE, {})
  } catch (err) {
    if (typeof window !== "undefined" && window.bngVue?.gotoGameState) {
      window.bngVue.gotoGameState(NOHESI_HUB_ROUTE)
    }
  }
})
</script>

<style scoped>
.nh-pause-redirect {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  border-radius: 6px;
  background: #0d1015;
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #f4f6f8;
  font-family: "Segoe UI", "Inter", Roboto, Arial, sans-serif;
  font-weight: 700;
  font-size: 13.5px;
  letter-spacing: 0.02em;
}

.nh-pause-accent {
  width: 3px;
  height: 16px;
  border-radius: 2px;
  background: #E11D48;
  flex-shrink: 0;
}
</style>
