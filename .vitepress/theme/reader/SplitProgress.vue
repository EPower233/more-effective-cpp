<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onContentUpdated, useData } from 'vitepress'

// Teek tracks the window. In landmark-based comparisons each edition has
// its own scrollport. Precisely paired rows still use the window as usual.
const { lang } = useData()
const progress = ref(0)
const visible = ref(false)
const action = computed(() => lang.value.startsWith('en')
  ? 'Back to top of both panes, primary pane ' + progress.value + '%'
  : '两栏回到顶部，主栏进度 ' + progress.value + '%')

let primary: HTMLElement | null = null
let peer: HTMLElement | null = null
let holder: HTMLElement | null = null
let rootChanges: MutationObserver | undefined
let peerChanges: MutationObserver | undefined
let dimensions: ResizeObserver | undefined
let frame = 0
let mounted = false

function queue() {
  if (mounted && !frame) frame = requestAnimationFrame(update)
}

function clearGutter() {
  holder?.style.removeProperty('--reader-progress-gap')
  holder?.removeAttribute('data-progress-gutter')
}

function release() {
  dimensions?.disconnect()
  peerChanges?.disconnect()
  clearGutter()
  holder = primary = peer = null
  visible.value = false
}

function update() {
  frame = 0
  const html = document.documentElement
  const container = html.classList.contains('bilingual-split')
    ? document.querySelector<HTMLElement>('.VPDoc .content-container') : null
  const main = container?.querySelector<HTMLElement>(':scope > .main .vp-doc')
  const other = container?.querySelector<HTMLElement>(':scope > .bilingual-source')
  if (!container || !main || !other) return release()
  const localTop = document.querySelector<HTMLElement>('.VPLocalNav .reader-top')
  if (holder !== container || primary !== main || peer !== other) {
    release()
    holder = container
    primary = main
    peer = other
    peerChanges?.observe(other, { childList: true })
    for (const el of [container, main, other, main.firstElementChild, localTop])
      if (el) dimensions?.observe(el)
  }
  const top = localTop?.getBoundingClientRect()
  const hasTop = localTop && top && top.width && top.height && top.bottom > 0 && top.top < window.innerHeight
    && top.right > 0 && top.left < html.clientWidth && getComputedStyle(localTop).visibility !== 'hidden'
  const range = main.scrollHeight - main.clientHeight
  if (hasTop || !main.clientHeight || !other.clientHeight || other.querySelector(':scope > .bilingual-peer-status') ||
      (range <= 1 && other.scrollHeight <= other.clientHeight + 1)) {
    clearGutter()
    visible.value = false
    return
  }

  // Use the existing gutter first. Reserve only the missing pixels inside
  // the grid for custom page widths. No transparent hit area over the text.
  const gutter = html.clientWidth - container.getBoundingClientRect().right
  const gap = Math.ceil(60 - gutter)
  if (gap <= 0) clearGutter()
  else if (container.style.getPropertyValue('--reader-progress-gap') !== gap + 'px') {
    container.style.setProperty('--reader-progress-gap', gap + 'px')
    container.setAttribute('data-progress-gutter', '')
  }
  const offset = Math.max(0, main.scrollTop)
  progress.value = range <= 1 ? 0 : offset >= range - 1 ? 100 : Math.min(99, Math.round(100 * offset / range))
  visible.value = offset > 1 || other.scrollTop > 1 || window.scrollY > 1
}

function backToTop() {
  const start = { top: 0, behavior: 'instant' } as const
  primary?.scrollTo(start)
  peer?.scrollTo(start)
  window.scrollTo(start)
  queue()
}

function onScroll(event: Event) {
  if (primary && (event.target === primary || event.target === peer || event.target === document)) queue()
}

onContentUpdated(queue)
onMounted(() => {
  mounted = true
  dimensions = new ResizeObserver(queue)
  peerChanges = new MutationObserver(queue)
  rootChanges = new MutationObserver(queue)
  rootChanges.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('scroll', onScroll, { capture: true, passive: true })
  window.addEventListener('resize', queue)
  queue()
})
onBeforeUnmount(() => {
  mounted = false
  rootChanges?.disconnect()
  cancelAnimationFrame(frame)
  document.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', queue)
  release()
})
</script>

<template>
  <Teleport to="body">
    <button v-if="visible" class="reader-split-progress" type="button"
      :title="action" :aria-label="action" :style="{ '--progress': progress + '%' }" @click="backToTop">
      <span>{{ progress }}%</span>
    </button>
  </Teleport>
</template>

<style>
.reader-split-progress { display: none }
@media screen {
  html.bilingual-split .tk-right-bottom-button__button.back-top { display: none !important }
  html.bilingual-split .VPDoc .content-container[data-progress-gutter] {
    box-sizing: border-box;
    padding-right: var(--reader-progress-gap, 0px);
  }
  html.bilingual-split .reader-split-progress {
    position: fixed;
    right: 12px;
    bottom: max(78px, env(safe-area-inset-bottom));
    z-index: 19;
    display: grid;
    box-sizing: border-box;
    width: 40px;
    height: 40px;
    padding: 3px;
    border: 0;
    border-radius: 50%;
    background: conic-gradient(var(--vp-c-brand-1) var(--progress), var(--vp-c-divider) 0);
    color: var(--vp-c-text-1);
    font: 600 11px/1 var(--vp-font-family-base);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    box-shadow: 0 2px 8px #0002;
  }
  .reader-split-progress span { display: grid; place-items: center; border-radius: 50%; background: var(--vp-c-bg) }
  .reader-split-progress:hover { color: var(--vp-c-brand-1) }
  .reader-split-progress:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px }
}
</style>
