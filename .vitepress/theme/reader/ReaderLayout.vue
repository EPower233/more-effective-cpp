<script setup lang="ts">
import { computed, ref, shallowRef, nextTick, watch, onMounted, onBeforeUnmount } from 'vue'
import { useData, onContentUpdated, withBase } from 'vitepress'
import Teek from 'vitepress-theme-teek'
import BookGuide from './BookGuide.vue'
import SeriesMenu from './SeriesMenu.vue'
import AnswerReturn from './AnswerReturn.vue'
import StudyNotes from './StudyNotes.vue'
import MathViewer from './MathViewer.vue'
import PlateViewer from './PlateViewer.vue'
import TableReader from './TableReader.vue'
import settings from '../../book-settings.json'
import './reading.css'
import { installFormulaReflow } from './reflow'
import ReadingOptions from './ReadingOptions.vue'
import ReadingPlace from './ReadingPlace.vue'
import SplitProgress from './SplitProgress.vue'
import '../paper.css'

defineProps<{ split?: boolean }>()
const { page, frontmatter, lang, site } = useData()
const english = computed(() => lang.value.startsWith('en'))
const t = (zh: string, en: string) => english.value ? en : zh
const front = computed(() => /(?:^|\s)book-frontispiece(?:\s|$)/.test(frontmatter.value.pageClass || '') ||
  frontmatter.value.layout === 'home' || /^(?:(?:en|zh)\/)?index\.md$/.test(page.value.relativePath))
const isDoc = computed(() => !front.value && !page.value.isNotFound && (frontmatter.value.layout ?? 'doc') === 'doc')
const textPanel = ref<HTMLDialogElement>()
const guidePanel = ref<HTMLDialogElement>()
const notes = ref<InstanceType<typeof StudyNotes>>()
const guideOpen = ref(false)
const hasSourceCode = ref(false)
const hasGuide = ref(false)
const narrow = ref(false)
const desktop = ref(false)
const local = shallowRef<HTMLElement | null>(null)
const exportUrl = computed(() => import.meta.env.PROD &&
  (settings as {markdownDownloads?:string[]}).markdownDownloads?.includes(page.value.relativePath)
  ? withBase('/reader-markdown/' + page.value.relativePath.split('/').map(encodeURIComponent).join('/'))
  : '')
function closeType() { textPanel.value?.close() }
function openType() {
  const panel = textPanel.value
  if (!panel || panel.open) return
  hasSourceCode.value = !!document.querySelector('.VPDoc .vp-doc pre.shiki:not(.reader-transcript *)')
  panel.showModal()
  panel.scrollTop = 0
}
function measure() {
  narrow.value = window.innerWidth < 960
  desktop.value = window.innerWidth >= 1280
  local.value = document.querySelector('.VPLocalNav .container')
  hasGuide.value = !!document.querySelector('.VPDoc .main .vp-doc :is(h2,h3,h4,h5,h6)[id]')
}
function readTop() {
  if (document.documentElement.classList.contains('bilingual-split')) {
    for (const el of document.querySelectorAll('.VPDoc main .vp-doc,.bilingual-peer-pane'))
      el.scrollTo({top:0, behavior:'instant'})
  }
  window.scrollTo({top: 0, behavior: 'instant'})
}
async function showGuide() {
  guideOpen.value = true
  await nextTick()
  guidePanel.value?.showModal()
}
function showNotes() {
  textPanel.value?.close()
  notes.value?.open()
}
async function printChapter() {
  closeType()
  const images = Array.from(document.querySelectorAll<HTMLImageElement>('.VPDoc main .vp-doc img'))
  for (const image of images) image.loading = 'eager'
  await Promise.race([Promise.allSettled([...images.map(img => img.decode()), document.fonts.ready]),
    new Promise(resolve => setTimeout(resolve, 4500))])
  requestAnimationFrame(() => window.print())
}
let disposeMath: undefined | (() => void)
function shortcuts(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.altKey || !event.key) return
  const field = event.target instanceof Element
    && event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox]')
  const mod = event.ctrlKey || event.metaKey
  const search = (mod && event.key === 'k') || (!field && event.key === '/')
  if (search) {
    // The local search overlay is not a native dialog. A modal above it
    // would leave the results inert, including same-page search matches.
    for (const layer of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) layer.close()
    const palette = document.querySelector<HTMLElement>('#reader-theme-trigger[aria-expanded=true]')
    palette?.click()
    return
  }
  if (event.key.toLowerCase() !== 'm' || mod || event.shiftKey || field || event.repeat ||
      document.querySelector('dialog[open],.VPLocalSearchBox,.VPNavScreen.open')) return
  if (!isDoc.value && !front.value) return
  event.preventDefault()
  showNotes()
}
onMounted(() => {
  measure()
  disposeMath = installFormulaReflow(document.body)
  window.addEventListener('keydown', shortcuts, true)
  window.addEventListener('resize', measure)
})
onContentUpdated(() => nextTick(measure))
watch(() => page.value.relativePath, () => {
  textPanel.value?.close()
  guidePanel.value?.close()
  nextTick(measure)
})
onBeforeUnmount(() => {
  disposeMath?.()
  window.removeEventListener('keydown', shortcuts, true)
  window.removeEventListener('resize', measure)
})
</script>

<template>
  <Teek.Layout>
    <template #nav-bar-content-after>
      <SeriesMenu />
      <slot name="nav-bar-content-after" />
      <Teleport v-if="isDoc || front" :to="local || 'body'" :disabled="!local || !narrow || !isDoc">
        <div class="reader-tools" :class="{ 'reader-doc-tools': isDoc }">
          <button v-if="isDoc && hasGuide && (narrow || (split && desktop) || !local)" class="reader-guide-btn" type="button"
            aria-haspopup="dialog" @click="showGuide">{{ t('本节目录','Sections') }}</button>
          <button class="reader-save book-mark-toggle" type="button" aria-keyshortcuts="M" aria-haspopup="dialog"
            :aria-label="t('书签与笔记','Bookmarks and notes')" :title="t('书签与笔记','Bookmarks and notes')" @click="showNotes">
            <svg width="18" height="20" viewBox="0 0 18 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3.5 2h11v15.5L9 14l-5.5 3.5z" stroke-linejoin="round"/></svg>
          </button>
          <button v-if="isDoc" class="reader-type book-type-toggle" type="button" aria-haspopup="dialog"
            :title="t('阅读设置','Reading settings')" :aria-label="t('阅读设置','Reading settings')" @click="openType">Aa</button>
        </div>
      </Teleport>
      <Teleport v-if="isDoc && local" :to="local">
        <button v-if="hasGuide && !narrow && !desktop" type="button" class="reader-mid-guide" aria-haspopup="dialog"
          @click="showGuide">{{ t('本节目录','Sections') }}</button>
        <button class="reader-top" type="button" @click="readTop">{{ t('回顶部','Top') }} ↑</button>
      </Teleport>
    </template>
    <template #aside-outline-after><BookGuide v-if="isDoc && !split" :mobile="false" /></template>
    <template #doc-after><slot name="doc-after" /></template>
    <template #layout-bottom>
      <template v-if="isDoc">
        <MathViewer />
        <PlateViewer />
        <TableReader />
        <dialog ref="guidePanel" class="reader-panel" :aria-label="t('本节目录','Sections')"
          @click.self="guidePanel?.close()" @close="guideOpen=false">
          <div class="reader-inner">
            <header>{{ t('本节目录','Sections') }}<button autofocus :aria-label="t('关闭','Close')" @click="guidePanel?.close()">×</button></header>
            <BookGuide v-if="guideOpen" mobile @choose="guidePanel?.close()" />
          </div>
        </dialog>
      </template>
      <ReadingPlace :reading="isDoc" />
      <SplitProgress />
      <StudyNotes ref="notes" />
      <dialog ref="textPanel" class="reader-panel reader-type-panel" aria-labelledby="reader-options-title"
        @click.self="closeType">
        <div class="reader-inner">
          <header><span id="reader-options-title">{{ t('阅读设置','Reading settings') }}</span>
            <button autofocus :aria-label="t('关闭','Close')" @click="closeType">×</button>
          </header>
          <ReadingOptions :split="split" :has-code="hasSourceCode">
            <template #language><slot name="reader-language" :close="closeType" /></template>
            <template #shortcuts>
              <button @click="showNotes">
                <svg width="15" height="16" viewBox="0 0 18 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3.5 2h11v15.5L9 14l-5.5 3.5z" stroke-linejoin="round"/></svg>
                {{ t('书签与笔记','Bookmarks and notes') }}
              </button>
              <button v-if="hasGuide" @click="closeType(); showGuide()">{{ t('本节目录','Sections') }}</button>
            </template>
            <button @click="printChapter">{{ split ? t('打印主栏','Print primary column') : t('打印本节','Print chapter') }}</button>
            <a v-if="exportUrl" :href="exportUrl" download>{{ t('导出本节 Markdown','Download Markdown') }}</a>
          </ReadingOptions>
        </div>
      </dialog>
    </template>
  </Teek.Layout>
  <AnswerReturn />
</template>
