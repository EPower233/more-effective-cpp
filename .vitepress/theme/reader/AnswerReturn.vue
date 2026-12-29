<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { getScrollOffset, onContentUpdated, useData, useRouter } from 'vitepress'
import { answerLink, headingLabel, numberedHeading, owningExercise } from './guide'

const { lang, site } = useData()
const router = useRouter()
const visible = ref(false)
const primary = () => document.querySelector<HTMLElement>('.VPDoc .main .vp-doc')
const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()))
const path = (url: URL) => url.pathname.replace(/\.html$/, '') + url.search + url.hash
type ReturnPoint = {
  href: string; id: string; label: string; target: string
  y: number; width: number; height: number; split: boolean; peer?: number
}
let source: ReturnPoint | undefined
let restoring: AbortController | undefined

function refresh() {
  if (!source) return
  let id = ''
  try { id = decodeURIComponent(location.hash.slice(1)) } catch {}
  const matches = path(new URL(location.href)) === source.target
  visible.value = matches && !!primary()?.contains(document.getElementById(id))
  if (!matches) source = undefined
}

// Only follow a real answer link in a numbered exercise or its guide. Capture
// before scrolling, including the source of a many-to-one answer.
function remember(event: MouseEvent) {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const link = event.target instanceof Element && event.target.closest('a[href]')
  const article = primary()
  if (!(link instanceof HTMLAnchorElement) || !article || link.closest('.bilingual-peer-pane')) return
  const sourceId = link.closest('.guide-current, .reader-preview') && link.dataset.bookSource
  let heading = sourceId ? document.getElementById(sourceId) : null
  if (!heading && article.contains(link) && answerLink(link)) {
    heading = owningExercise(link, article)
  }
  if (!heading?.id || !article.contains(heading)) return
  const label = headingLabel(heading)
  if (numberedHeading(label)?.kind !== 'exercise') return
  // VitePress may already have pushed the destination URL in its window
  // capture listener. The mounted article still belongs to the old route.
  const url = new URL(router.route.path, location.origin)
  if (url.pathname === location.pathname) url.search = location.search
  const target = new URL(link.getAttribute('href')!, url)
  if (target.origin !== location.origin || !target.pathname.startsWith(site.value.base)) return
  url.hash = encodeURIComponent(heading.id)
  source = {
    href: url.href, id: heading.id, label, y: heading.getBoundingClientRect().top,
    width: innerWidth, height: innerHeight,
    target: path(target), split: document.documentElement.classList.contains('bilingual-split'),
    peer: document.querySelector('.bilingual-peer-pane')?.scrollTop,
  }
  // In split mode the pane updates history directly, without hashchange.
  if (url.pathname === target.pathname && url.search === target.search) nextTick(refresh)
}

function move(scroller: Element, top: number) {
  const limit = scroller.scrollHeight - scroller.clientHeight
  const clamped = Math.max(0, Math.min(top, limit))
  if (Math.abs(clamped - scroller.scrollTop) > 0.5) scroller.scrollTo({ top: clamped, behavior: 'instant' })
}

// The last question may initially be pinned to the end of a shorter article.
// Keep the entry coordinate, not that temporary scroll limit. Formula reflow
// runs in batches and can still move the heading after fonts.ready resolves.
function restore(point: ReturnPoint, article: HTMLElement, heading: HTMLElement, job: AbortController) {
  const { signal } = job
  let pending = 0
  function align() {
    pending = 0
    if (signal.aborted || !heading.isConnected || location.href !== point.href) return job.abort()
    const split = document.documentElement.classList.contains('bilingual-split')
    const scroller = split ? article : document.scrollingElement ?? document.documentElement
    const rect = heading.getBoundingClientRect()
    let y = point.y
    if (split !== point.split || innerWidth !== point.width || innerHeight !== point.height) {
      const pane = split ? article.getBoundingClientRect() : null
      const top = pane ? pane.top + 12 : getScrollOffset()
      y = Math.max(top, Math.min(y, (pane?.bottom ?? innerHeight) - rect.height))
    }
    move(scroller, scroller.scrollTop + rect.top - y)
    if (split && point.split && point.peer !== undefined) {
      const peer = document.querySelector('.bilingual-peer-pane')
      if (peer) move(peer, point.peer)
    }
  }
  function schedule() {
    if (!signal.aborted && !pending) pending = requestAnimationFrame(align)
  }
  const sizes = new ResizeObserver(schedule)
  sizes.observe(document.body)
  sizes.observe(article)
  // In split view only the content inside the fixed-height pane grows.
  if (article.firstElementChild) sizes.observe(article.firstElementChild)
  // A delayed parallel article can pin its hash without resizing the page.
  article.addEventListener('scroll', schedule, { signal })
  window.addEventListener('resize', schedule, { signal })
  document.fonts?.ready.then(schedule)
  const timeout = window.setTimeout(() => job.abort(), 3000)
  signal.addEventListener('abort', () => {
    clearTimeout(timeout)
    sizes.disconnect()
    cancelAnimationFrame(pending)
  }, { once: true })
  align()
  if (!heading.hasAttribute('tabindex')) {
    heading.tabIndex = -1
    heading.addEventListener('blur', () => heading.removeAttribute('tabindex'), { once: true })
  }
  heading.focus({ preventScroll: true })
}

async function back() {
  const point = source
  if (!point) return
  visible.value = false
  restoring?.abort()
  const job = new AbortController()
  restoring = job
  const stop = () => job.abort()
  // Never keep correcting the page after the reader takes control.
  for (const type of ['wheel', 'pointerdown', 'touchstart', 'keydown', 'popstate', 'hashchange']) {
    window.addEventListener(type, stop, { capture: true, passive: true, signal: job.signal })
  }
  let tracking = false
  try {
    await router.go(point.href)
    // The hash may change without replacing the article. Let both the router
    // and the optional parallel pane finish their queued anchor jumps first.
    await frame()
    await frame()
    const article = primary()
    const heading = document.getElementById(point.id)
    if (job.signal.aborted || !article || !heading || !article.contains(heading) ||
        location.href !== point.href || headingLabel(heading) !== point.label) return
    restore(point, article, heading, job)
    tracking = true
  } finally {
    if (!tracking) stop()
    if (source === point) refresh()
  }
}

onContentUpdated(() => nextTick(refresh))
onMounted(() => {
  document.addEventListener('click', remember, true)
  window.addEventListener('hashchange', refresh)
})
onBeforeUnmount(() => {
  restoring?.abort()
  document.removeEventListener('click', remember, true)
  window.removeEventListener('hashchange', refresh)
})
</script>

<template>
  <button v-if="visible" type="button" class="reader-return" @click="back">
    ↩ {{ lang.startsWith('zh') ? '返回原题' : 'Back to question' }}
  </button>
</template>

<style scoped>
.reader-return {
  position:fixed; z-index:20; inset-inline-start:50%; transform:translateX(-50%);
  bottom:calc(16px + env(safe-area-inset-bottom)); min-height:44px; padding:6px 16px;
  border:1px solid var(--vp-c-divider); border-radius:24px; box-shadow:var(--vp-shadow-2);
  color:var(--vp-c-brand-1); background:var(--vp-c-bg); font-size:14px; white-space:nowrap
}
.reader-return:focus-visible { outline:2px solid currentColor }
@media print { .reader-return { display:none } }
</style>
