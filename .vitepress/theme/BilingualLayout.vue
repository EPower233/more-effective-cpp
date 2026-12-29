<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getScrollOffset, useData, useRoute, useRouter, withBase } from 'vitepress'
import { TkArticleCodeBlock } from 'vitepress-theme-teek'
import ReaderLayout from './reader/ReaderLayout.vue'
import bilingualMapSource from '../bilingual-map.json?raw'
import settings from '../book-settings.json'
import {
  editionPosition, findFragment, hashFor, initBilingualSync, isolatePeerIds, pairPassages, position, readingTarget, withinBlock,
  type NamedLandmark,
} from './syncScroll'

interface BilingualMap {
  zhToEn?: Record<string, string>
  enToZh?: Record<string, string>
  zh_to_en?: Record<string, string>
  en_to_zh?: Record<string, string>
  landmarks?: Record<string, NamedLandmark[]>
  fragments?: Record<string, Record<string, string>>
}

// A book with thousands of independently checked landmarks should
// not contribute thousands of exported object properties to Rollup's AST.
const bilingualMap = JSON.parse(bilingualMapSource) as BilingualMap
const bookSettings = settings as { split?: boolean; sidenotes?: boolean }
const route = useRoute()
const router = useRouter()
const { site, frontmatter } = useData()
const storageKey = site.value.base + ':bilingual-split'
const sidenoteKey = site.value.base + ':book-sidenotes'

function remember(key: string, value?: string) {
  try {
    if (value === undefined) return localStorage.getItem(key)
    localStorage.setItem(key, value)
  } catch { /* Private browsing can disable storage. */ }
  return null
}

const splitEnabled = ref(false)
const sidenotesEnabled = ref(true)
const pageHasMarginNotes = ref(false)
const peerHtml = ref('')
const peerLoading = ref(false)
const peerError = ref('')
const peerPaneRef = ref<HTMLElement | null>(null)
const wideEnough = ref(false)
const linkedScroll = ref(true)
const paneMode = ref(false)
let clearRows: (() => void) | undefined
let firstView = true
// A shorter split pane may hit its scroll limit before the original line can
// reach the top. Remember that line only while the reader stays at the limit.
let clampedEntry: { point: HTMLElement; fraction: number; scroll: number; hash: string } | undefined

let sync: ReturnType<typeof initBilingualSync> | null = null
let peerRequest: AbortController | null = null
let media: MediaQueryList | null = null
let restoreRouteHook: (() => void) | null = null

function encodeRoute(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

// Page data is relative to the source root, independent of the deployed base.
const currentArticle = computed(() =>
  '/' + route.data.relativePath.replace(/(?:(^|\/)index)?\.md$/, '$1'),
)
const isEnglish = computed(() => currentArticle.value.startsWith('/en/'))
const articlePage = computed(() =>
  !route.data.isNotFound && (frontmatter.value?.layout ?? 'doc') === 'doc' &&
  !/^\/(?:zh\/|en\/)?$/.test(currentArticle.value) &&
  !String(frontmatter.value?.pageClass ?? '').split(/\s+/).includes('book-frontispiece'),
)
const showSidenoteToggle = computed(
  () => articlePage.value && bookSettings.sidenotes !== false && pageHasMarginNotes.value,
)

function reverseRoutes(routes: Record<string, string>) {
  const reverse: Record<string, string | null> = {}
  for (const [from, to] of Object.entries(routes)) reverse[to] = to in reverse ? null : from
  return reverse
}
const forward = bilingualMap.zhToEn ?? bilingualMap.zh_to_en
const backward = bilingualMap.enToZh ?? bilingualMap.en_to_zh
const zhToEn = forward ?? reverseRoutes(backward ?? {})
const enToZh = backward ?? reverseRoutes(forward ?? {})
const pairedRoute = computed<string | null>(() => {
  const cur = currentArticle.value
  const peers = isEnglish.value ? enToZh : zhToEn
  const peer = peers[cur] ?? peers[cur.replace(/\/$/, '')]
  if (peer === '/en' || peer === '/zh') return peer + '/'
  return peer ?? null
})

const alignment = computed(() => {
  const zh = isEnglish.value ? pairedRoute.value ?? '' : currentArticle.value
  const short = zh.replace(/\/$/, '')
  return {
    landmarks: bilingualMap.landmarks?.[zh] ?? bilingualMap.landmarks?.[short] ?? [],
    fragments: bilingualMap.fragments?.[zh] ?? bilingualMap.fragments?.[short] ?? {},
  }
})

const canPair = computed(() => Boolean(pairedRoute.value))
const canSplit = computed(() => Boolean(bookSettings.split) && canPair.value && articlePage.value)
const activeSplit = computed(() => splitEnabled.value && canSplit.value)
type Mode = 'zh' | 'en' | 'split'
const mode = computed<Mode>(() => activeSplit.value ? 'split' : isEnglish.value ? 'en' : 'zh')
const modes = computed<Mode[]>(() => canSplit.value ? ['zh', 'en', 'split'] : ['zh', 'en'])
const labels = { zh: '中文', en: 'English', split: '中英对照' }

function chooseMode(value: Mode, close?: () => void) {
  close?.()
  if (value === 'split') {
    if (canSplit.value) splitEnabled.value = true
  } else goToLocale(value)
}

function mainArticle() {
  return document.querySelector<HTMLElement>('.VPDoc .content-container .main .vp-doc')
}

function toggleScrollLink() {
  linkedScroll.value = !linkedScroll.value
  sync?.setLinked(linkedScroll.value)
}

function restoreSingle(target: HTMLElement, fraction = 0) {
  const rect = target.getBoundingClientRect()
  const top = window.scrollY + rect.top + rect.height * fraction - getScrollOffset()
  window.scrollTo({ top, behavior: 'instant' })
}

async function goToLocale(target: 'zh' | 'en') {
  const dest = pairedRoute.value
  const lang = isEnglish.value ? 'en' : 'zh'
  if (!dest || target === lang) {
    splitEnabled.value = false
    return
  }
  const source = mainArticle()
  const split = document.documentElement.classList.contains('bilingual-split')
  const locate = source && editionPosition(source, lang, alignment.value, getScrollOffset(), split,
    split && sync ? peerPaneRef.value : null, linkedScroll.value)
  splitEnabled.value = false
  await router.go(withBase(encodeRoute(dest)))
  await nextTick()
  // Verify the actual translated article before publishing a fragment. This
  // also works without split mode or a second fetch of the translated HTML.
  if (currentArticle.value !== dest || location.hash) return
  const article = mainArticle()
  if (!article || !locate) return
  const { match, top } = locate(article, getScrollOffset())
  if (match?.id) history.replaceState(history.state, '', hashFor(match.id))
  window.scrollTo({ top, behavior: 'instant' })
}

function toggleSplit() {
  if (!canSplit.value) return
  splitEnabled.value = !splitEnabled.value
}

function applySidenoteClass() {
  if (typeof document === 'undefined') return
  pageHasMarginNotes.value = Boolean(mainArticle()?.querySelector('.book-margin-note') ||
    (activeSplit.value && peerPaneRef.value?.querySelector('.book-margin-note')))
  document.documentElement.classList.toggle('book-sidenotes', sidenotesEnabled.value && showSidenoteToggle.value)
}

function rewriteRelativeUrls(container: HTMLElement, articleUrl: string) {
  const baseUrl = new URL(articleUrl, window.location.origin)
  for (const img of container.querySelectorAll<HTMLImageElement>('img[src]')) {
    const src = img.getAttribute('src')
    if (!src || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(src)) continue
    const resolved = new URL(src, baseUrl)
    img.setAttribute('src', resolved.pathname + resolved.search + resolved.hash)
  }
  for (const a of container.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = a.getAttribute('href')
    if (!href || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(href)) continue
    const resolved = new URL(href, baseUrl)
    a.setAttribute('href', resolved.pathname + resolved.search + resolved.hash)
  }
}

async function loadPeerAndBind(samePage: boolean) {
  const entering = firstView || !samePage
  firstView = false
  const primaryPane = mainArticle()
  const oldSplit = document.documentElement.classList.contains('bilingual-split')
  const resume = samePage && oldSplit && clampedEntry?.point.isConnected &&
    clampedEntry.hash === location.hash && primaryPane?.scrollTop === clampedEntry.scroll ? clampedEntry : undefined
  clampedEntry = undefined
  const point = resume?.point ?? (primaryPane && samePage && (oldSplit || clearRows || activeSplit.value)
    ? readingTarget(primaryPane, oldSplit, getScrollOffset(), !clearRows)
    : null)
  const fraction = resume?.fraction ?? (primaryPane && point ? withinBlock(primaryPane, point, oldSplit, getScrollOffset()) : 0)
  clearRows?.()
  clearRows = undefined
  peerRequest?.abort()
  peerRequest = null
  sync?.dispose()
  sync = null
  paneMode.value = false
  linkedScroll.value = true
  peerHtml.value = ''
  peerError.value = ''
  peerLoading.value = false

  const peerRoute = pairedRoute.value
  const active = activeSplit.value
  document.documentElement.classList.toggle('bilingual-split', active)
  document.documentElement.classList.toggle('bilingual-en-primary', active && isEnglish.value)

  if (!active || !peerRoute || !primaryPane) {
    if (point) restoreSingle(point, fraction)
    return
  }
  window.scrollTo({ top: 0, behavior: 'instant' })
  const desired = point ? position(primaryPane, point) + fraction * point.getBoundingClientRect().height : 0
  primaryPane.scrollTop = desired
  if (point && desired > primaryPane.scrollTop + 1) {
    clampedEntry = { point, fraction, scroll: primaryPane.scrollTop, hash: location.hash }
  }

  const request = new AbortController()
  peerRequest = request
  peerLoading.value = true
  try {
    const htmlPath = peerRoute.endsWith('/') ? peerRoute + 'index.html' : peerRoute + '.html'
    const targetUrl = withBase(encodeRoute(htmlPath))
    const res = await fetch(targetUrl, { signal: request.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const html = await res.text()
    if (request.signal.aborted) return
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const vpDoc = doc.querySelector<HTMLElement>('.VPDoc .main .vp-doc')
    if (!vpDoc) throw new Error('Paired .vp-doc not found')
    const peerArticleUrl = res.url || targetUrl
    rewriteRelativeUrls(vpDoc, peerArticleUrl)
    isolatePeerIds(vpDoc)
    peerHtml.value = vpDoc.innerHTML
    peerLoading.value = false
    await nextTick()
    if (request.signal.aborted) return
    applySidenoteClass()
    const peerPane = peerPaneRef.value
    if (peerPane) {
      const primaryUrl = withBase(encodeRoute(currentArticle.value))
      const hash = location.hash
      const linked = entering && findFragment(primaryPane, hash)
      const currentPoint = linked || readingTarget(primaryPane, true, 0, true)
      const inside = currentPoint && !linked ? withinBlock(primaryPane, currentPoint, true, 0) : 0
      clearRows = pairPassages(primaryPane, peerPane, isEnglish.value, alignment.value, peerArticleUrl)
      if (clearRows) {
        document.documentElement.classList.remove('bilingual-split')
        primaryPane.scrollTop = 0
        if (currentPoint) restoreSingle(currentPoint, inside)
        // VitePress may have queued a scroll calculated while the temporary
        // pane still had its own scrollbar. Recheck the deep link after it.
        const current = clearRows
        if (linked) requestAnimationFrame(() => requestAnimationFrame(() => {
          if (clearRows === current && hash === location.hash && linked.isConnected) restoreSingle(linked)
        }))
        return
      }
      // A mid-paragraph scroll is already positioned. Pin only a landmark
      // jump, so the delayed peer cannot rewind the primary to a block start.
      const initial = inside > 0 ? null : currentPoint
      sync = isEnglish.value
        ? initBilingualSync(peerPane, primaryPane, peerArticleUrl, primaryUrl, alignment.value, primaryPane, initial)
        : initBilingualSync(primaryPane, peerPane, primaryUrl, peerArticleUrl, alignment.value, primaryPane, initial)
      paneMode.value = true
      if (!linkedScroll.value) sync.setLinked(false)
    }
  } catch (err) {
    if (!request.signal.aborted) peerError.value = err instanceof Error ? err.message : String(err)
  } finally {
    if (peerRequest === request) {
      peerRequest = null
      peerLoading.value = false
    }
  }
}

watch([() => route.path, activeSplit, splitEnabled], ([path], [previous]) => {
  if (typeof window === 'undefined') return
  remember(storageKey, splitEnabled.value ? '1' : '0')
  applySidenoteClass()
  loadPeerAndBind(path === previous)
}, { flush: 'post' })

watch([sidenotesEnabled, showSidenoteToggle], () => {
  if (typeof window === 'undefined') return
  remember(sidenoteKey, sidenotesEnabled.value ? '1' : '0')
  applySidenoteClass()
  nextTick(() => window.dispatchEvent(new Event('resize')))
}, { flush: 'post' })

function refreshViewport() {
  wideEnough.value = Boolean(media?.matches)
}

onMounted(() => {
  // Keyboard search calls router.go() even within the current article, where
  // route.path does not change and the browser emits no hashchange event.
  const previous = router.onAfterRouteChange
  const after = async (href: string) => {
    await previous?.(href)
    sync?.followHash()
  }
  router.onAfterRouteChange = after
  restoreRouteHook = () => {
    if (router.onAfterRouteChange === after) router.onAfterRouteChange = previous
  }
  media = window.matchMedia('(min-width: 1280px)')
  refreshViewport()
  media.addEventListener('change', refreshViewport)
  if (remember(storageKey) === '1' && bookSettings.split) splitEnabled.value = true
  nextTick(() => { firstView = false })
  const savedSn = remember(sidenoteKey)
  if (savedSn !== null) sidenotesEnabled.value = savedSn === '1'
  applySidenoteClass()
})

onBeforeUnmount(() => {
  clearRows?.()
  peerRequest?.abort()
  sync?.dispose()
  restoreRouteHook?.()
  media?.removeEventListener('change', refreshViewport)
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('bilingual-split', 'bilingual-en-primary', 'book-sidenotes')
  }
})
</script>

<template>
  <ReaderLayout :split="activeSplit">
    <template #nav-bar-content-after>
      <div v-if="canPair" class="bilingual-switcher" role="group" :aria-label="isEnglish ? 'Language mode' : '正文语言'">
        <button
          v-for="value in modes"
          :key="value"
          type="button"
          class="bilingual-btn"
          :class="{ active: mode === value, 'bilingual-btn-split': value === 'split' }"
          :aria-pressed="mode === value"
          :title="labels[value]"
          @click="value === 'split' ? toggleSplit() : chooseMode(value)"
        >
          {{ value === 'split' && !wideEnough ? '对照' : labels[value] }}
        </button>
      </div>
      <div v-if="showSidenoteToggle" class="bilingual-switcher sidenote-switcher" role="group" :aria-label="isEnglish ? 'Margin notes position' : '边注位置'">
        <button
          type="button"
          class="bilingual-btn bilingual-btn-sidenote"
          :class="{ active: sidenotesEnabled }"
          :aria-pressed="sidenotesEnabled"
          :title="isEnglish ? 'Place notes in the margin when the column has room' : '栏宽足够时将边注放到正文旁侧'"
          @click="sidenotesEnabled = !sidenotesEnabled"
        >
          {{ isEnglish ? 'Sidenotes' : '边注旁置' }}
        </button>
      </div>
    </template>

    <template #reader-language="{ close }">
      <div v-if="canPair" class="reader-row reader-language">
        <span>{{ isEnglish ? 'Language' : '正文语言' }}</span>
        <div>
          <button v-for="value in modes" :key="value" type="button" :aria-pressed="mode === value"
            @click="chooseMode(value, close)">{{ value === 'split' ? '对照' : labels[value] }}</button>
        </div>
      </div>
      <div v-if="paneMode" class="reader-row reader-scroll">
        <span>{{ isEnglish ? 'Scrolling' : '对照滚动' }}</span>
        <div>
          <button type="button" :aria-pressed="linkedScroll" @click="!linkedScroll && toggleScrollLink()">{{ isEnglish ? 'Linked' : '联动' }}</button>
          <button type="button" :aria-pressed="!linkedScroll" @click="linkedScroll && toggleScrollLink()">{{ isEnglish ? 'Separate' : '独立' }}</button>
        </div>
      </div>
      <div v-if="showSidenoteToggle" class="reader-row reader-sidenotes">
        <span>{{ isEnglish ? 'Sidenotes' : '边注位置' }}</span>
        <div>
          <button type="button" :aria-pressed="!sidenotesEnabled" @click="sidenotesEnabled = false">{{ isEnglish ? 'Inline' : '随文' }}</button>
          <button type="button" :aria-pressed="sidenotesEnabled" @click="sidenotesEnabled = true">{{ isEnglish ? 'Auto' : '自动旁置' }}</button>
        </div>
      </div>
    </template>

    <template #doc-after>
      <div v-if="activeSplit" class="bilingual-divider">
        <span>↑ {{ isEnglish ? 'English' : '中文' }}</span>
        <button type="button" :disabled="!paneMode" :aria-pressed="linkedScroll" @click="toggleScrollLink">
          {{ isEnglish ? (linkedScroll ? 'Scroll together' : 'Scroll separately') : (linkedScroll ? '联动滚动' : '独立滚动') }}
        </button>
        <span>{{ isEnglish ? '中文' : 'English' }} ↓</span>
      </div>
      <div
        v-if="activeSplit"
        ref="peerPaneRef"
        class="bilingual-peer-pane bilingual-source vp-doc"
        :lang="isEnglish ? 'zh-CN' : 'en-US'"
        :aria-label="isEnglish ? 'Chinese Edition' : 'English Edition'"
      >
        <div v-if="peerLoading" role="status" class="bilingual-peer-status">{{ isEnglish ? 'Loading paired edition…' : '正在载入英文版…' }}</div>
        <div v-else-if="peerError" role="status" class="bilingual-peer-status">
          {{ isEnglish ? 'The paired page is unavailable. Try opening it separately.' : '暂时无法加载对照页，可切换语言单独打开。' }}
          <button type="button" @click="loadPeerAndBind(true)">{{ isEnglish ? 'Retry' : '重试' }}</button>
        </div>
        <div v-else v-html="peerHtml" />
        <!-- Reapply Teek's normal code behavior after the paired article is available. -->
        <TkArticleCodeBlock v-if="peerHtml && !peerLoading" />
      </div>
    </template>
  </ReaderLayout>
</template>
