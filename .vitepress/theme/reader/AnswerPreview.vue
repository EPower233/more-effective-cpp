<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useData } from 'vitepress'
import { answerPreview } from './answerPreview'
import type { Entry } from './guide'

const props = defineProps<{ entry: Entry }>()
const emit = defineEmits<{ choose: [] }>()
const { lang, site } = useData()
const zh = computed(() => lang.value.startsWith('zh'))
const title = computed(() => zh.value ? '预览答案' : 'Preview answer')
const dialog = ref<HTMLDialogElement>()
const trigger = ref<HTMLButtonElement>()
const body = ref<HTMLElement>()
const label = ref('')
const loading = ref(false)
let request: AbortController | undefined

async function open() {
  const controller = new AbortController()
  request = controller
  loading.value = true
  label.value = ''
  body.value!.replaceChildren()
  dialog.value!.showModal()
  dialog.value!.scrollTop = 0
  const timeout = setTimeout(() => controller.abort(), 10000)
  try {
    const result = await answerPreview(props.entry, site.value.base, controller.signal)
    if (result && !controller.signal.aborted && dialog.value?.open) {
      label.value = result.label
      body.value!.replaceChildren(result.content)
    }
  } catch {
    // The original link always remains usable, even offline or with no SSR.
  } finally {
    clearTimeout(timeout)
    if (request === controller) loading.value = false
  }
}

function reset() {
  request?.abort()
  body.value?.replaceChildren()
  trigger.value?.focus({ preventScroll: true })
}
function follow(event: MouseEvent) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  dialog.value?.close()
  emit('choose')
}
onBeforeUnmount(() => {
  request?.abort()
  dialog.value?.close()
})
</script>

<template>
  <button ref="trigger" class="guide-preview" type="button" aria-haspopup="dialog" @click="open">{{ title }}</button>
  <dialog ref="dialog" class="reader-panel reader-preview" :aria-label="title" @close="reset" @click.self="dialog?.close()">
    <div class="reader-inner">
      <header>
        <strong>{{ label || title }}</strong>
        <button type="button" autofocus :aria-label="zh ? '关闭' : 'Close'" @click="dialog?.close()">×</button>
      </header>
      <a :href="entry.answer" :data-book-source="entry.heading" @click="follow">{{ zh ? '查看完整答案' : 'Open full answer' }}</a>
      <p v-if="loading || !label" role="status">{{ loading ? (zh ? '正在加载…' : 'Loading…') :
        (zh ? '此答案无法预览，请打开完整答案。' : 'Preview unavailable. Open the full answer instead.') }}</p>
      <div ref="body" class="answer-text" />
    </div>
  </dialog>
</template>

<style scoped>
.guide-preview { padding:5px 10px; margin-bottom:6px; border-radius:6px; color:var(--vp-c-brand-1); background:var(--vp-c-brand-soft) }
.reader-preview { width:min(650px, calc(100vw - 26px)); font:var(--reader-size)/var(--reader-leading) var(--reader-face); overflow-wrap:anywhere }
.reader-preview header { position:sticky; top:0; background:var(--vp-c-bg); z-index:1; gap:10px }
.reader-preview header button { flex-shrink:0 }
.reader-preview a { color:var(--vp-c-brand-1); text-decoration:underline; display:inline-block; padding-block:8px }
.answer-text :deep(p) { margin:0 0 .9em }
.answer-text :deep(:is(ol,ul)) { list-style:revert; padding-left:1.6em }
.answer-text :deep(:is(pre,.katex-display)) { overflow:auto; padding-block:.4em }
.answer-text :deep(img:not(.inline-glyph)) { display:block; margin:1em auto; height:auto; max-width:100% }
.answer-text :deep(.inline-glyph) { display:inline-block; height:1.25em; vertical-align:middle }
.answer-text :deep(.answer-table) { display:block; margin:1em 0; overflow:auto }
.answer-text :deep(table) { font-size:.92em; border-collapse:collapse; margin:auto; line-height:1.55 }
.answer-text :deep(:is(th,td)) { padding:.32em .65em; border:1px solid var(--vp-c-divider) }
.answer-text :deep(th) { background:var(--vp-c-bg-soft); font-weight:600 }
.answer-text :deep(:is(th,td) p) { margin:0 }
.answer-text :deep(.katex-display) { padding:.45em 0 }
</style>
