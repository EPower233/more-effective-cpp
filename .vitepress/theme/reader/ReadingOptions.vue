<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useData } from 'vitepress'
import { useNamespace, useStorage } from 'vitepress-theme-teek'

import settings from '../../book-settings.json'
import BookSpotlight from '../BookSpotlight.vue'
import { followCode } from './codeflow'
import './codeflow.css'

defineProps<{ split?: boolean, hasCode?: boolean }>()
const { isDark, lang, site } = useData()
const key = 'reading:' + site.value.base + ':' + settings.title
const t = <T,>(zh: T, en: T) => lang.value.startsWith('en') ? en : zh
// SSR has no storage or OS color preference. Mount the controls with
// their real values instead of hydrating the server's default selection.
const ready = ref(false)
const ns = useNamespace('theme-enhance')
// Share the same sources of truth as Teek's book menu.
const layout = useStorage(ns.storageKey('layoutMode'), 'original')
const enabled = useStorage(ns.storageKey('spotlight'), true)
const style = useStorage(ns.storageKey('spotlightStyle'), 'aside')
const light = computed(() => enabled.value ? style.value : 'off')
const size = ref(0)
const base = ref(17)
// Teek unmounts the toolbar at 768px. A narrow desktop window can still
// have a precise mouse and a wheel, unlike an ordinary touch phone.
const smallPointer = ref(false)
let media: MediaQueryList | undefined
function checkPointer() { smallPointer.value = !!media?.matches }
const serif = ref(false)
const leading = ref(1.86)
const wrapCode = ref(false)
let untrack: (() => void) | undefined
const width = ref('standard')
const cream = ref(false)
const paper = computed(() => isDark.value ? 'dark' : cream.value ? 'cream' : 'day')

function spotlight(choice: string) {
  if (choice !== 'off') style.value = choice
  enabled.value = choice !== 'off'
}
function usePaper(value: string) {
  // The binary switch should return to the last light sheet after a night.
  if (value !== 'dark') cream.value = value === 'cream'
  isDark.value = value === 'dark'
  apply()
}
function measure() {
  base.value = Math.round(parseFloat(getComputedStyle(document.querySelector('.VPDoc main .vp-doc') || document.body).fontSize)) - size.value
  if (![16,17].includes(base.value)) base.value = innerWidth < 960 ? 16 : 17
}
function apply(persist = true) {
  size.value = Math.max(-2, Math.min(6, size.value))
  const doc = document.documentElement
  doc.style.setProperty('--reader-adjust', size.value + 'px')
  doc.classList.toggle('reader-serif', serif.value)
  doc.dataset.bookWidth = width.value
  if (wrapCode.value && !untrack) untrack = followCode()
  if (!wrapCode.value && untrack) { untrack(); untrack = undefined }
  doc.toggleAttribute('data-book-wrap-code', wrapCode.value)
  doc.toggleAttribute('data-book-cream', paper.value === 'cream')
  if (leading.value === 1.86) doc.style.removeProperty('--reader-leading')
  else doc.style.setProperty('--reader-leading', String(leading.value))
  if (!persist) return
  // The original three entries remain readable by earlier builds.
  const values = [size.value, serif.value, leading.value === 2.12, leading.value, width.value, cream.value, wrapCode.value]
  try { localStorage.setItem(key, JSON.stringify(values)) } catch {}
}
function reset() {
  size.value = 0
  serif.value = false
  wrapCode.value = false
  leading.value = 1.86
  layout.value = 'original'
  width.value = 'standard'
  spotlight('aside')
  usePaper('day')
}
function syncSheet() {
  document.documentElement.toggleAttribute('data-book-cream', paper.value === 'cream')
  // VitePress SSR always renders the day switch, even for a saved dark
  // preference. Keep the accessible state aligned on the initial render.
  for (const el of document.querySelectorAll('.VPSwitchAppearance')) {
    el.setAttribute('aria-checked', String(isDark.value))
  }
}
watch(isDark, syncSheet, { flush: 'post' })
function restore() {
  try {
    const [adjust, face, loose, line, measure, warm, wrap] = JSON.parse(localStorage.getItem(key) || '[]')
    size.value = Number.isInteger(adjust) ? adjust : 0
    serif.value = face === true
    leading.value = [1.58,1.75,1.86,2.12].includes(line) ? line : loose ? 2.12 : 1.86
    width.value = ['compact','standard','wide'].includes(measure) ? measure : 'standard'
    cream.value = warm === true
    wrapCode.value = wrap === true
  } catch {}
  apply(false)
  syncSheet()
}
function onStorage(event: StorageEvent) {
  if (event.key === key || event.key === null) restore()
}
onMounted(() => {
  restore()
  media = window.matchMedia('(max-width: 768px) and (pointer: fine)')
  checkPointer()
  media.addEventListener('change',checkPointer)
  window.addEventListener('storage', onStorage)
  measure()
  ready.value = true
  window.addEventListener('resize', measure, { passive: true })
})
onBeforeUnmount(() => {
  untrack?.()
  document.documentElement.removeAttribute('data-book-wrap-code')
  media?.removeEventListener('change',checkPointer)
  window.removeEventListener('resize', measure)
  window.removeEventListener('storage', onStorage)
})
const spacing = [1.58,1.75,1.86,2.12]
const widths = ['compact','standard','wide']
const tones = ['day','cream','dark']
const modes = ['off','aside','under']
</script>

<template>
  <BookSpotlight v-if="ready && smallPointer" :enabled="enabled" />
  <template v-if="ready">
    <div class="reader-row">
      <span>{{ t('正文字号', 'Text size') }}</span>
      <div class="size-step" role="group" :aria-label="t('正文字号', 'Text size')">
        <button :disabled="size <= -2" :aria-label="t('减小字号', 'Smaller text')" @click="size--; apply()">−</button>
        <button :aria-label="t('默认字号', 'Default text size')" :title="t('恢复默认字号', 'Reset text size')" @click="size=0; apply()">{{ base + size }}</button>
        <button :disabled="size >= 6" :aria-label="t('增大字号', 'Larger text')" @click="size++; apply()">+</button>
      </div>
    </div>
    <slot name="language" />
    <div class="reader-row">
      <span>{{ t('字体', 'Font') }}</span>
      <div role="group" :aria-label="t('字体', 'Font')">
        <button :aria-pressed="serif" @click="serif=true; apply()">{{ t('衬线', 'Serif') }}</button>
        <button :aria-pressed="!serif" @click="serif=false; apply()">{{ t('无衬线', 'Sans') }}</button>
      </div>
    </div>
    <div class="reader-row">
      <span>{{ t('行距', 'Spacing') }}</span>
      <div role="group" :aria-label="t('行距', 'Spacing')">
        <button v-for="(name,i) in t(['紧凑','适中','标准','宽松'], ['Tight','Close','Normal','Loose'])" :key="name"
          :aria-pressed="leading === spacing[i]" @click="leading=spacing[i]; apply()">{{ name }}</button>
      </div>
    </div>
    <div v-if="!split" class="reader-row option-width">
      <span>{{ t('栏宽', 'Width') }}</span>
      <div role="group" :aria-label="t('栏宽', 'Width')">
        <button v-for="(name,i) in t(['窄','标准','宽'], ['Narrow','Normal','Wide'])" :key="name"
          :aria-pressed="layout === 'original' && width === widths[i]"
          @click="layout='original'; width=widths[i]; apply()">{{ name }}</button>
      </div>
      <p v-if="layout !== 'original'">{{ t('正在使用自定布局，选择栏宽可切回正文布局。', 'Choosing a width also resets the custom page layout.') }}</p>
    </div>
    <div class="reader-row">
      <span>{{ t('纸色', 'Paper') }}</span>
      <div role="group" :aria-label="t('纸色', 'Paper')">
        <button v-for="(name,i) in t(['白昼','暖纸','深色'], ['Day','Warm','Dark'])" :key="name"
          :aria-pressed="paper === tones[i]" @click="usePaper(tones[i])">{{ name }}</button>
      </div>
    </div>
    <div v-if="hasCode" class="reader-row">
      <span>{{ t('代码', 'Code') }}</span>
      <div role="group" :aria-label="t('代码换行', 'Code wrapping')">
        <button data-code-mode="source" :aria-pressed="!wrapCode" @click="wrapCode=false; apply()">{{ t('原行', 'Original') }}</button>
        <button data-code-mode="wrap" :aria-pressed="wrapCode" @click="wrapCode=true; apply()">{{ t('自动折行', 'Wrap lines') }}</button>
      </div>
    </div>
    <div class="reader-row option-spotlight">
      <span>{{ t('聚光灯', 'Spotlight') }}</span>
      <div role="group" :aria-label="t('聚光灯', 'Spotlight')">
        <button v-for="(name,i) in t(['关闭','侧边','底色'], ['Off','Side','Tint'])" :key="name"
          :aria-pressed="light === modes[i]" @click="spotlight(modes[i])">{{ name }}</button>
      </div>
    </div>
    <div class="reader-links"><slot name="shortcuts" /></div>
    <div class="reader-links reader-actions"><button @click="reset">{{ t('恢复默认', 'Reset') }}</button><slot /></div>
  </template>
</template>

<style>
.reader-type-panel .reader-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 0;
}
.reader-type-panel .reader-row + .reader-row { border-top: 1px solid var(--vp-c-divider) }
.reader-type-panel .reader-row p { flex: 1 0 100%; font-size: 12px; color: var(--vp-c-text-2) }
.reader-type-panel .reader-row > div { display: flex; align-items: center; gap: 2px; padding: 3px; border-radius: 8px; background: var(--vp-c-bg-mute, #f1f1f2) }
html.dark .reader-type-panel .reader-row > div:not(.size-step) { background: var(--vp-c-bg-mute, #282a31) }
.reader-type-panel .reader-row button {
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--vp-c-text-2);
  border-radius: 6px;
}
.reader-type-panel .reader-row button[aria-pressed=true] { color: var(--vp-c-brand-1); background: var(--vp-c-bg); box-shadow: 0 1px 4px #18292812 }
.reader-type-panel .reader-row button:disabled { opacity: .35 }
.reader-type-panel .reader-row > .size-step { gap: 14px; padding: 0; background: transparent }
.reader-type-panel .size-step button { padding: 0; width: 31px; height: 31px; border: 1px solid var(--vp-c-divider); font-size: 18px }
.reader-type-panel .size-step button:nth-child(2) { color: var(--vp-c-text-1); font-size: 14px; font-variant-numeric: tabular-nums; width: 24px; border: 0 }
.reader-type-panel .reader-row button:hover:not(:disabled) { color: var(--vp-c-brand-1) }
@media (max-width:767px) { .reader-type-panel .option-width { display: none } }
@media (pointer: coarse), (pointer: none) { .reader-type-panel .option-spotlight { display: none } }
@media (max-width:420px) {
  .reader-type-panel .reader-row { padding: 9px 0; gap: 5px }
  .reader-type-panel .reader-row button { padding-inline: clamp(5px, 3.8vw - 7px, 10px); min-height: 31px }
}
/* The reading width is a cap; the outer VitePress column can be narrower.
   In that case let the wide preset reclaim some inner padding, and size
   the narrow preset relative to the space actually available. */
@media (min-width:768px) {
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=standard] .Layout .VPDoc.has-sidebar:not(.book-frontispiece) .content-container { max-width: 768px }
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=wide] .Layout .VPDoc.has-sidebar:not(.book-frontispiece) .content-container { max-width: 910px }
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=compact] .Layout .VPDoc.has-sidebar:not(.book-frontispiece) .content-container {
    max-width: min(86%, 644px)
  }
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=wide] .Layout .VPDoc.has-sidebar:not(.book-frontispiece) {
    padding-inline: 12px
  }
}
@media (min-width:960px) {
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=wide] .Layout .VPDoc.has-sidebar:not(.book-frontispiece) {
    padding-inline: 8px
  }
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=wide] .Layout .VPDoc > .container > .content {
    padding-inline: 4px
  }
}
@media (min-width:1280px) {
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=wide] .Layout .VPDoc.has-sidebar:not(.book-frontispiece) {
    padding-inline: 12px
  }
  html:not(.bilingual-split,.bilingual-paired)[layout-mode=original][data-book-width=wide] .Layout .VPDoc > .container > .content {
    padding-inline: 8px
  }
}
.reader-type-panel .reader-row { margin: 0 }
.reader-type-panel .reader-row button { min-width: 0 }
.reader-type-panel .reader-links { display: flex; justify-content: space-between; gap: 4px 14px; padding-top: 11px; margin-top: 11px }
.reader-type-panel .reader-links > * { display:inline-flex; align-items:center; gap:6px; font-size:14px; line-height:32px }
.reader-type-panel .reader-links > *:hover { text-decoration:underline; text-underline-offset:3px }
.reader-type-panel .reader-links.reader-actions { padding-top:12px }
.reader-type-panel .reader-inner > header { padding:11px 0; font-size:15px }
.reader-type-panel .reader-inner > header button { margin-right:-7px }
.reader-type-panel .reader-inner > header button:hover { text-decoration: none; background: var(--vp-c-bg-soft); border-radius:8px }
@media (max-width: 420px) {
  .reader-type-panel .reader-inner { padding-inline:14px }
  .reader-type-panel .reader-row button { font-size:12px }
  .reader-type-panel .reader-links > * { font-size:13px }
}
</style>
