<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import settings from '../../book-settings.json'

type Volume = { text: string, link: string }
const { lang, page } = useData()
const menu = ref<HTMLDetailsElement>()
const options = settings as { series?: Volume[], seriesTitle?: string }
const label = computed(() => options.seriesTitle || (lang.value.startsWith('en') ? 'Books' : '系列书目'))
const href = (entry: Volume) => entry.link.startsWith('/') ? withBase(entry.link) : entry.link
function close(focus = false) {
  if (!menu.value?.open) return
  menu.value.open = false
  if (focus) menu.value.querySelector('summary')?.focus()
}
function outside(e: Event) { if (e.target instanceof Node && !menu.value?.contains(e.target)) close() }
function escape(e: KeyboardEvent) { if (e.key === 'Escape') close(true) }
const reset = () => close()
watch(() => page.value.relativePath, reset)
onMounted(() => {
  if (!menu.value) return
  document.addEventListener('pointerdown',outside)
  document.addEventListener('focusin',outside)
  document.addEventListener('keydown',escape)
  window.addEventListener('resize',reset)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown',outside)
  document.removeEventListener('focusin',outside)
  document.removeEventListener('keydown',escape)
  window.removeEventListener('resize',reset)
})
</script>
<template>
  <details class="reader-series" ref="menu" v-if="options.series?.length">
    <summary>{{ label }} <svg aria-hidden="true" viewBox="0 0 12 8" width="10" height="7"><path d="m1 1 5 5 5-5" stroke="currentColor" stroke-width="1.5" fill="none"/></svg></summary>
    <nav :aria-label="label">
      <a v-for="volume in options.series" :key="volume.link" :href="href(volume)"
        :aria-current="volume.link === '/' ? 'true' : undefined" @click="reset">{{ volume.text }}</a>
    </nav>
  </details>
</template>
<style>
.reader-series {display:none;position:relative;flex-shrink:0}
.reader-series summary {display:flex;align-items:center;list-style:none;gap:7px;cursor:pointer;min-height:40px;padding:0 8px;font-weight:500;font-size:14px}
.reader-series summary::-webkit-details-marker {display:none}
.reader-series summary:hover,.reader-series[open] summary {color:var(--vp-c-brand-1)}
.reader-series[open] summary svg {transform:rotate(180deg)}
.reader-series nav {position:absolute;top:calc(100% + 5px);right:0;box-shadow:var(--vp-shadow-3);padding:9px;border:1px solid var(--vp-c-divider);background:var(--vp-c-bg-elv);border-radius:12px;min-width:207px}
.reader-series nav a {display:block;white-space:nowrap;line-height:34px;font-size:14px;border-radius:6px;padding:1px 12px}
.reader-series nav a:hover {background:var(--vp-c-bg-soft)}
.reader-series nav a:is(:hover,[aria-current]) {color:var(--vp-c-brand-1)}
.VPNavBar .content-body:has(.reader-series) .VPNavBarMenuLink.vp-external-link-icon::after {display:none}
.VPNavBar .content-body:has(.reader-series) .VPNavBarMenuLink {padding-inline:9px;font-size:13px}
@media (min-width:768px) and (max-width:1339px) {
  .VPNavBar .content-body:has(.reader-series) .VPNavBarMenu {display:none}
  .VPNavBar .content-body .reader-series {display:block}
}
@media (min-width:1340px) and (max-width:1435px) {
  .VPNavBar .content-body:has(.reader-series) .VPNavBarSearch :is(.DocSearch-Button-Placeholder,.DocSearch-Button-Keys) {display:none}
  .VPNavBar .content-body:has(.reader-series) .DocSearch-Button {min-width:36px;padding:0 8px}
}
@media (min-width:1340px) and (max-width:1500px) {
  html:is(.bilingual-split,.bilingual-paired) .VPNavBar .content-body:has(.reader-series) .VPNavBarMenu {display:none}
  html:is(.bilingual-split,.bilingual-paired) .VPNavBar .content-body .reader-series {display:block}
}
</style>
