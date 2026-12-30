<template>
  <div class="nh-pause-redirect">A abrir NoHesi OS...</div>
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
  padding: 20px;
  color: #00E5FF;
  font-family: 'Segoe UI', Roboto, Arial, sans-serif;
  font-weight: 700;
  font-size: 14px;
}
</style>
