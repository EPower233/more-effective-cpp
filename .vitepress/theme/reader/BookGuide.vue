<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { getScrollOffset, useData, onContentUpdated } from 'vitepress'

import AnswerPreview from './AnswerPreview.vue'
import { findEntries, headingEntries, headingLabel, numberedHeading, type Entry, type Kind } from './guide'

const props = defineProps<{ mobile?: boolean }>()
const emit = defineEmits<{ choose: [] }>()
const { lang } = useData()
const zh = computed(() => lang.value.startsWith('zh'))
const labels = computed(() => zh.value
  ? { nav: '本节目录', exercise: '习题速查', answer: '答案速查', input: '输入题号', multiple: '有多个匹配，请选择', shared: '共用答案', view: '查看答案', section: '小节标题', numbers: '按题号', go: '跳转', missing: '本节没有这个编号', prev: '前一组', next: '后一组' }
  : { nav: 'On this page', exercise: 'Exercises', answer: 'Answers', input: 'Number', multiple: 'Choose a match', shared: 'Shared answer', view: 'View answer', section: 'Headings', numbers: 'Numbers', go: 'Go', missing: 'Number not found', prev: 'Previous group', next: 'Next group' })

type Heading = { id: string; label: string; level: number }
type Group = { kind: Kind; entries: Entry[]; page: number; input: string; error: boolean; matches: Entry[]; answered: number }
const headings = shallowRef<Heading[]>([])
const groups = ref<Group[]>([])
const current = ref('')
const size = 25
const visible = (g: Group) => g.entries.slice(g.page * size, (g.page + 1) * size)
const hash = (id: string) => '#' + encodeURIComponent(id).replace(/\*/g, '%2A')
const selected = shallowRef<Entry>()
const showNumbers = ref(false)
const switchable = computed(() => props.mobile && groups.value.length && headings.value.length)
function select(id: string, entry?: Entry) {
  current.value = id
  selected.value = entry
  if (entry) {
    const g = groups.value.find(g => g.entries.includes(entry))
    if (g) g.page = Math.floor(g.entries.indexOf(entry) / size)
  }
}

let article: HTMLElement | null = null
let nodes: HTMLElement[] = []
let frame = 0
let preferred: Entry | undefined
const byAnchor = new Map<string, HTMLElement>()

function scan() {
  article?.removeEventListener('scroll', schedule)
  article = document.querySelector<HTMLElement>('.VPDoc .main .vp-doc')
  article?.addEventListener('scroll', schedule, { passive: true })
  nodes = Array.from(article?.querySelectorAll<HTMLElement>('h2[id],h3[id],h4[id],h5[id],h6[id]') ?? [])
    .filter(el => el.id && !el.closest('.ignore-header, .bilingual-peer-pane'))
  preferred = undefined
  byAnchor.clear()
  const outline: Heading[] = []
  const index: Group[] = []
  for (const el of nodes) {
    byAnchor.set(el.id, el)
    const label = headingLabel(el)
    if (!label) continue
    const match = numberedHeading(label)
    if (!match) {
      outline.push({ id: el.id, level: Number(el.tagName[1]), label })
      continue
    }
    const { kind, numbers } = match
    let group = index.find(g => g.kind === kind)
    if (!group) {
      group = { kind, entries: [], page: 0, input: '', error: false, matches: [], answered: 0 }
      index.push(group)
    }
    const entries = headingEntries(el, kind, numbers)
    for (const entry of entries) byAnchor.set(entry.id, el)
    group.entries.push(...entries)
    group.answered += entries.filter(e => e.answer).length
  }
  headings.value = outline
  groups.value = index
  select('')
  update()
  showNumbers.value = !!selected.value
}

function fragment() {
  try { return decodeURIComponent(location.hash.slice(1)) } catch { return '' }
}

function update() {
  if (!article || !nodes.length) return
  const split = document.documentElement.classList.contains('bilingual-split')
  const top = split ? article.getBoundingClientRect().top + 12 : getScrollOffset()
  const bottom = split ? article.getBoundingClientRect().bottom : window.innerHeight
  let low = 0, high = nodes.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (nodes[mid].getBoundingClientRect().top <= top + 2) low = mid + 1
    else high = mid
  }
  // A jump near the end of the article may hit the scroll limit.
  let id = nodes[low - 1]?.id ?? ''
  const atEnd = split ? article.scrollTop + article.clientHeight >= article.scrollHeight - 2
    : window.scrollY + bottom >= document.documentElement.scrollHeight - 2
  const anchor = fragment()
  const target = anchor && byAnchor.get(anchor)
  if (target && target.id !== id) {
    const y = target.getBoundingClientRect().top
    const alias = target.id === anchor ? undefined : document.getElementById(anchor)?.getBoundingClientRect().top
    if (y >= top - 3 && (y <= top + 3 || (atEnd && y < bottom) ||
      (alias !== undefined && alias <= top + 3))) id = target.id
  }
  if (id === current.value && (!target || target.id !== id || selected.value?.id === anchor)) return
  for (const g of groups.value) {
    const entries = g.entries.filter(e => e.heading === id)
    if (!entries.length) continue
    const exact = entries.filter(e => e.id === anchor)
    const previous = entries.find(e => e === preferred && e.id === anchor)
    select(id, previous ?? (exact.length === 1 ? exact[0] : entries[0]))
    return
  }
  select(id)
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; update() })
}
onContentUpdated(() => nextTick(scan))
onMounted(() => {
  scan()
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('hashchange', schedule)
  window.addEventListener('resize', schedule)
})
onBeforeUnmount(() => {
  article?.removeEventListener('scroll', schedule)
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('hashchange', schedule)
  window.removeEventListener('resize', schedule)
})

function choose(event: MouseEvent, id: string, entry?: Entry) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  preferred = entry
  select(id, entry)
  emit('choose')
}

async function jump(g: Group, event: Event) {
  const form = event.currentTarget as HTMLFormElement
  g.matches = findEntries(g.input, g.kind, g.entries)
  if (g.matches.length !== 1) {
    g.error = true
    return
  }
  const i = g.entries.indexOf(g.matches[0])
  g.page = Math.floor(i / size)
  g.input = ''
  g.error = false
  await nextTick()
  // Use the same anchor event for VitePress and the paired pane's hash sync.
  form.closest('.guide-questions')?.querySelectorAll<HTMLAnchorElement>('.guide-grid a')[i % size]?.click()
}
</script>

<template>
  <nav v-if="groups.length || (mobile && headings.length)" class="book-guide"
    :class="{ 'guide-sheet': mobile }" :aria-label="labels.nav">
    <div v-if="switchable" class="guide-choice">
      <button type="button" :aria-pressed="!showNumbers" @click="showNumbers=false">{{ labels.section }}</button>
      <button type="button" :aria-pressed="showNumbers" @click="showNumbers=true">{{ labels.numbers }}</button>
    </div>
    <div v-if="mobile && headings.length" v-show="!switchable || !showNumbers" class="guide-list">
      <a v-for="h in headings" :key="h.id" :href="hash(h.id)"
        :style="{ paddingInlineStart: (h.level - 1) * 12 + 'px' }"
        :aria-current="current === h.id ? 'location' : undefined"
        @click="choose($event, h.id)">{{ h.label }}</a>
    </div>
    <section v-for="g in groups" v-show="!switchable || showNumbers" :key="g.kind" class="guide-questions" :aria-label="labels[g.kind]">
      <div class="guide-head">
        <strong>{{ labels[g.kind] }}</strong>
        <span>{{ g.entries.length }}{{ zh ? ' 题' : '' }}</span>
      </div>
      <form class="guide-jump" @submit.prevent="jump(g, $event)">
        <input v-model="g.input" type="text" maxlength="64" enterkeyhint="go" autocomplete="off" :placeholder="labels.input"
          :aria-label="labels[g.kind] + ' ' + labels.input" :aria-invalid="g.error" @input="g.error = false">
        <button type="submit">{{ labels.go }}</button>
      </form>
      <div role="status" class="guide-error">{{ g.error ? (g.matches.length ? labels.multiple : g.input.trim() ? labels.missing : labels.input) : '' }}</div>
      <div v-if="g.error && g.matches.length" class="guide-matches">
        <a v-for="(e,i) in g.matches" :key="i" :href="hash(e.id)" @click="choose($event, e.heading, e)">
          {{ e.full }} · #{{ e.id }}
        </a>
      </div>
      <div v-if="selected && g.entries.includes(selected)" class="guide-current">
        <span v-if="g.kind === 'answer' && selected.shared">{{ labels.shared }} · {{ selected.shared }}</span>
        <a v-if="selected.answer" :href="selected.answer" :data-book-source="selected.heading" @click="emit('choose')">{{ labels.view }} · {{ selected.full }}</a>
      </div>
      <AnswerPreview v-if="selected?.answer && g.entries.includes(selected)" :key="selected.heading"
        :entry="selected" @choose="emit('choose')" />
      <div class="guide-grid" :class="{ long: visible(g).some(e => e.number.length > 3) }">
        <a v-for="(e, i) in visible(g)" :key="i" :href="hash(e.id)"
          :aria-label="labels[g.kind] + ' ' + e.number + (e.answer ? ' · ' + labels.view : '')"
          :title="e.full + (e.answer ? ' · ' + labels.view : '')"
          :class="{ answered: e.answer }"
          :aria-current="selected === e ? 'location' : undefined"
          @click="choose($event, e.heading, e)">{{ e.number }}</a>
      </div>
      <div v-if="g.answered" class="guide-key">{{ g.answered }} {{ zh ? '题有答案' : 'with answers' }}</div>
      <div v-if="g.entries.length > size" class="guide-page">
        <button type="button" :aria-label="labels.prev" :disabled="!g.page" @click="g.page--">←</button>
        <span aria-live="polite">{{ visible(g)[0].number }} – {{ visible(g).at(-1)?.number }}</span>
        <button type="button" :aria-label="labels.next" :disabled="(g.page + 1) * size >= g.entries.length" @click="g.page++">→</button>
      </div>
    </section>
  </nav>
</template>

<style scoped>
.book-guide { color: var(--vp-c-text-2); font: 13px/1.6 var(--vp-font-family-base); font-variant-numeric: tabular-nums; margin-block: 16px }
.book-guide :is(a,button,input):focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 1px }
.guide-sheet { font-size: 15px; margin: 0 }
.guide-list a { display: block; padding-block: 9px; overflow-wrap: anywhere; border-inline-start: 1px solid var(--vp-c-divider) }
.guide-list a[aria-current] { border-color: currentColor; color: var(--vp-c-brand-1); font-weight: 600 }
.guide-questions:not(:first-child) { border-top: 1px solid var(--vp-c-divider); margin-top: 16px; padding-top: 16px }
.guide-head, .guide-jump, .guide-page { display: flex; align-items: center; justify-content: space-between; gap: 6px }
.guide-head strong { color: var(--vp-c-text-1); font-size: 1.08em }
.guide-jump { margin-block: 10px; border: 1px solid var(--vp-c-divider); border-radius: 6px }
.guide-jump input { padding: 5px 8px; min-width: 0; width: 100%; color: var(--vp-c-text-1); background: transparent }
.guide-jump button { padding: 5px 10px; white-space: nowrap; color: var(--vp-c-brand-1) }
.guide-error:not(:empty) { margin-bottom: 8px; color: var(--vp-c-danger-1) }
.guide-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px }
.guide-grid a { display: grid; place-items: center; min-height: 31px; border-radius: 5px; background: var(--vp-c-bg-soft); overflow-wrap: anywhere }
.guide-grid a:hover, .guide-list a:hover, .guide-page button:enabled:hover { background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1) }
.guide-grid a[aria-current] { background: var(--vp-c-brand-1); color: var(--vp-c-bg); font-weight: 650 }
.guide-page { margin-top: 6px }
.guide-page button { font-size: 18px; width: 40px; min-height: 32px }
.guide-page button:disabled { opacity: .35; cursor: default }
.guide-sheet .guide-jump input { font-size: 16px }
.guide-sheet :is(.guide-grid a, button, input) { min-height: 44px }
.guide-grid.long { grid-template-columns: repeat(auto-fill,minmax(min(62px,100%),1fr)) }
.guide-grid .answered { position:relative }
.guide-key { margin-top:6px }
.guide-key::before { content:""; display:inline-block; width:5px; height:5px; border-radius:50%; background:currentColor; margin:0 5px 2px 0 }
.guide-grid .answered::after { content:''; position:absolute; top:3px; right:3px; width:5px; height:5px; border-radius:50%; background:currentColor }
.guide-choice { display:flex; gap:6px; margin-block:12px }
.guide-choice button { flex:1; border-radius:6px }
.guide-choice [aria-pressed=true] { color:var(--vp-c-brand-1); background:var(--vp-c-brand-soft) }
.guide-current, .guide-matches { overflow-wrap:anywhere }
.guide-matches { max-height:27dvh; overflow-y:auto }
.guide-current a, .guide-matches a { display:block; padding-block:6px; color:var(--vp-c-brand-1); text-decoration:underline }
.guide-current span { display:block; margin-bottom:6px }
</style>
