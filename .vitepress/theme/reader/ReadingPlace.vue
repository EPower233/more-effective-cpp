<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, shallowRef, ref, watch, nextTick } from 'vue'
import { getScrollOffset, onContentUpdated, useData, useRouter, withBase } from 'vitepress'
import { pagePath } from './studyNotes'
import settings from '../../book-settings.json'

const props = defineProps<{ reading: boolean }>()
const { page, site, lang } = useData()
const router = useRouter()
const store = 'reading-place:v1:' + JSON.stringify([site.value.base, settings.title])
type Place = { file: string, title: string, id: string, index: number, text: string, offset: number, gap?: number, viewport?: number }
const saved = ref<Place>()
const target = shallowRef<HTMLElement | null>(null)
const selector = 'h1,h2,h3,h4,h5,h6,p,pre,figure,table,.katex-display'
const primary = () => document.querySelector<HTMLElement>('.VPDoc main .vp-doc')
const isPane = () => document.documentElement.classList.contains('bilingual-split')
const elements = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>(selector))
  .filter(e => !e.closest('.bilingual-row-peer,.bilingual-peer-pane,.footnotes,.book-margin-note,dialog'))
const short = (el: HTMLElement) => {
  // Decorative reflows are width-dependent. Identify plates by stable
  // source names, and equations by their annotation, across device widths.
  const tex = el.matches('.katex-display') && el.querySelector('annotation')?.textContent
  const picture = el.querySelector('img')
  const raw = tex || el.textContent?.trim() || picture?.alt || picture?.getAttribute('src') || ''
  return raw.replace(/\s+/g,' ').trim().slice(0,96)
}
const english = computed(() => lang.value.startsWith('en'))
const route = (file: string) => {
  const path = pagePath(file)
  return withBase(path + (path.endsWith('/') || site.value.cleanUrls ? '' : '.html'))
}
const href = computed(() => saved.value ? route(saved.value.file) +
  (saved.value.id ? '#' + encodeURIComponent(saved.value.id) : '') : '')
let clock = 0
let active = ''
let pending = false
let navigating = false
function restore() {
  saved.value = undefined
  try {
    const x = JSON.parse(localStorage.getItem(store) || 'null')
    if (!x || typeof x.title !== 'string' || x.title.length > 512 ||
      typeof x.id !== 'string' || x.id.length > 1024 || typeof x.text !== 'string' ||
      x.text.length > 96 || !Number.isFinite(x.offset) || !Number.isSafeInteger(x.index) ||
      x.index < 0 || !route(x.file)) return
    encodeURIComponent(x.id)
    saved.value = x
  } catch { /* Disabled storage and invalid backups must not interrupt navigation. */ }
}
function mount() {
  active = props.reading ? page.value.relativePath : ''
  target.value = active ? null : document.querySelector<HTMLElement>('.VPDoc #book-resume')
  if (target.value) restore()
}
function remember() {
  clearTimeout(clock)
  if (!pending || !active || navigating || !props.reading || active !== page.value.relativePath) return
  pending = false
  const root = primary()
  if (!root || !root.isConnected || !root.getClientRects().length) return
  const nodes = elements(root)
  const top = isPane() ? root.getBoundingClientRect().top + 12 : getScrollOffset() + 12
  let index = nodes.findIndex(e => e.getBoundingClientRect().bottom > top && !!e.getClientRects().length)
  if (index < 0) index = nodes.length - 1
  const node = nodes[index]
  if (!node) return
  const box = node.getBoundingClientRect()
  const spot: Place = {
    file: active, title: (page.value.title || active).slice(0,512),
    id: nodes.slice(0,index+1).reverse().find(n => !!n.id)?.id || '',
    index, text: short(node), offset: Math.max(0, Math.min(1,(top - box.top) / Math.max(1,box.height)))
  }
  // At a shared row boundary the shorter translation can end several
  // lines before its peer. Preserve the distance to the next readable line,
  // not an artificial offset into the preceding paragraph.
  if (box.top > top && document.documentElement.classList.contains('bilingual-paired')) {
    spot.gap = Math.min(box.top - top, innerHeight * .6)
    spot.viewport = innerWidth
  }
  try { localStorage.setItem(store, JSON.stringify(spot)) } catch {}
}
function schedule(e?: Event) {
  if (!active || navigating || !props.reading) return
  if (e && e.target !== document && e.target !== primary()) return
  pending = true
  clearTimeout(clock)
  clock = window.setTimeout(remember, 320)
}
// A saved aligned row can first mount as an independent scrolling pane.
// Follow that one transition only. Never undo the reader's own movement.
function afterPairing(root: HTMLElement, place: () => void) {
  const stopEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide']
  let frame = 0
  const observer = new MutationObserver(() => {
    if (!document.documentElement.classList.contains('bilingual-paired')) return
    observer.disconnect()
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        stop()
        if (root === primary() && root.isConnected &&
            document.documentElement.classList.contains('bilingual-paired')) place()
      })
    })
  })
  const timer = window.setTimeout(stop, 3000)
  function stop() {
    observer.disconnect()
    cancelAnimationFrame(frame)
    clearTimeout(timer)
    for (const type of stopEvents) window.removeEventListener(type, stop, true)
  }
  for (const type of stopEvents) window.addEventListener(type, stop, { passive: true, capture: true })
  observer.observe(document.documentElement, {attributes:true, attributeFilter:['class']})
}
async function resume(e: MouseEvent) {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !saved.value) return
  e.preventDefault()
  const spot = saved.value
  navigating = true
  try {
    // Teek realigns an anchor on each content update. Let a regular click
    // resolve the recorded passage instead. New tabs still have a deep link.
    await router.go(route(spot.file))
    await nextTick()
    await document.fonts?.ready
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    if (page.value.relativePath !== spot.file) return
    const root = primary()
    if (!root) return
    const nodes = elements(root)
    let node = nodes[spot.index]
    if (!node || short(node) !== spot.text) {
      const matches = nodes.filter(e => spot.text && short(e) === spot.text)
      if (matches.length === 1) node = matches[0]
      else {
        const anchor = spot.id && document.getElementById(spot.id)
        if (!anchor || !root.contains(anchor)) return
        node = anchor
        spot.offset = 0
        delete spot.gap
      }
    }
    if (!node.getClientRects().length) return
    const place = () => {
      if (!root.contains(node) || spot.file !== page.value.relativePath) return
      const box = node.getBoundingClientRect()
      const gap = spot.viewport === innerWidth && typeof spot.gap === 'number' && Number.isFinite(spot.gap) &&
        document.documentElement.classList.contains('bilingual-paired')
        ? Math.min(innerHeight * .6, Math.max(0, spot.gap)) : 0
      const y = box.top + box.height * Math.min(1,Math.max(0,spot.offset)) - 12 - gap
      if (isPane()) root.scrollTop += y - root.getBoundingClientRect().top
      else window.scrollBy({ top: y - getScrollOffset(), behavior:'instant' })
    }
    if (spot.gap && isPane()) afterPairing(root, place)
    place()
  } finally {
    navigating = false
    schedule()
  }
}
function leaving() { if (document.visibilityState === 'hidden') remember() }
function storage(e: StorageEvent) { if (target.value && (e.key === store || e.key === null)) restore() }
function beforeLink(e: MouseEvent) {
  if (e.target instanceof Element && e.target.closest('a[href]')) remember()
}
watch(() => page.value.relativePath, () => {
  clearTimeout(clock)
  pending = false
  active = ''
  target.value = null
  nextTick(() => { mount(); schedule() })
})
onContentUpdated(() => nextTick(mount))
onMounted(() => {
  mount()
  schedule()
  document.addEventListener('scroll',schedule,{ passive:true,capture:true })
  document.addEventListener('click',beforeLink,true)
  document.addEventListener('visibilitychange',leaving)
  window.addEventListener('storage',storage)
  window.addEventListener('pagehide',remember)
})
onBeforeUnmount(() => {
  remember()
  document.removeEventListener('scroll',schedule,true)
  document.removeEventListener('click',beforeLink,true)
  document.removeEventListener('visibilitychange',leaving)
  window.removeEventListener('storage',storage)
  window.removeEventListener('pagehide',remember)
})
</script>
<template>
  <Teleport v-if="target && saved" :to="target">
    <a class="resume-link" target="_self" :href="href" @click="resume">
      <span>{{ english ? 'Continue reading' : '继续阅读' }}</span>
      <strong>{{ saved.title }}</strong> →
    </a>
  </Teleport>
</template>
<style>
#book-resume .resume-link {display:inline-flex;align-items:baseline;justify-content:center;gap:.5em;max-width:100%;margin-top:12px;font-size:14px;color:var(--vp-c-brand-1);line-height:1.55;text-decoration:none}
#book-resume .resume-link span {flex:none;color:var(--vp-c-text-2)}
#book-resume .resume-link strong {font-weight:500;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;min-width:0}
#book-resume .resume-link:hover strong {text-decoration:underline;text-underline-offset:3px}
</style>
