export type Kind = 'exercise' | 'answer'
export type Entry = {
  id: string
  heading: string
  number: string
  full: string
  shared: string
  answer?: string
}

const prefix = /^(答案|解答|(?:answers?|solutions?)(?:\s+to\s+(?:exercises?|problems?))?|习题|练习题?|问题|思考题|exercises?|ex\.|(?:practice\s+)?problems?|questions?)\s*/i
const number = /^(?:[a-z][.-])?\d+(?:[.-]\d+)*[a-z]?$/i
const isAnswer = (label: string) => /^(答案|解答|answer|solution|ans-)/i.test(label)
const clean = (s: string) => s.normalize('NFKC').trim().replace(/[‐‑‒–—−]/g, '-')
  .replace(/。/g, '.').replace(/\s*([.-])\s*/g, '$1')
const key = (s: string) => clean(s).toLowerCase().replace(/\d+/g, n => n.replace(/^0+(?=\d)/, ''))
const short = (s: string) => s.split(/[.-]/).at(-1)!

export function numberedHeading(label: string) {
  const text = clean(label)
  // Numbered homework has a difficulty suffix. Exclude unnumbered
  // sections such as "Homework (Code)" and unrelated prose headings.
  const homework = /^(?:作业|homework)\s*(\d+(?:[.-]\d+)+[a-z]?)\s*(?:\(\s*[*•·●]{1,4}\s*\))?$/i.exec(text)
  if (homework) return { kind: 'exercise' as const, numbers: [homework[1]] }
  const match = prefix.exec(text)
  if (!match) return
  const numbers = text.slice(match[0].length).split(/\s*[,、]\s*/)
  if (!numbers.every(n => number.test(n))) return
  const kind: Kind = isAnswer(match[1]) ? 'answer' : 'exercise'
  return { kind, numbers }
}

// Preserve the distinction between printed "2.3" and "2-3". Only a real,
// matching anchor may supply a section omitted from the printed heading.
function fromId(id: string, kind: Kind) {
  const m = /^(ex-|problem-|ans-)(.+)$/i.exec(id)
  if (!m || isAnswer(m[1]) !== (kind === 'answer') || !number.test(m[2])) return
  const parts = m[2].split('-')
  return parts.length < 3 ? m[2] : parts.slice(0, -1).join('.') + '-' + parts.at(-1)
}

export function findEntries(raw: string, kind: Kind, entries: Entry[]) {
  let text = clean(raw).replace(/^§\s*/, '')
  const anchor = /^#?((?:ex|ans|problem)-.+)$/i.exec(text)
  if (anchor) {
    if (isAnswer(anchor[1]) !== (kind === 'answer')) return []
    const id = key(anchor[1])
    return entries.filter(e => key(e.id) === id || key(e.heading) === id)
  }
  const label = prefix.exec(text)
  if (label) {
    if (isAnswer(label[1]) !== (kind === 'answer')) return []
    text = text.slice(label[0].length)
  }
  const citation = /^(?:((?:[a-z]|\d+)(?:\.\d+)*)\s*(习题|答案|解答|练习题?|思考题|第|#)\s*)?(?:第|#)?\s*([a-z\d.-]+)\s*题?$/i.exec(text)
  if (!citation) return []
  const [, section, marker, n] = citation
  if (marker && !/^[第#]$/.test(marker) && isAnswer(marker) !== (kind === 'answer')) return []
  const target = key(section ? section + '-' + n : n)
  if (!number.test(target)) return []
  return entries.filter(e => key(e.number) === target || key(e.full) === target || key(short(e.number)) === target)
}

export function headingLabel(el: HTMLElement) {
  const copy = el.cloneNode(true) as HTMLElement
  copy.querySelectorAll('.header-anchor, .ignore-header, .katex-html, annotation, a[data-book-answer]').forEach(n => n.remove())
  return copy.textContent?.replace(/\u200b/g, '').trim() ?? ''
}

export function answerLink(link: HTMLAnchorElement) {
  if (link.closest('.bilingual-peer-pane') || !link.hash || link.origin !== location.origin || link.matches('[download],[target],.header-anchor')) return false
  return link.hasAttribute('data-book-answer') ||
    /^(?:(?:查看)?(?:练习题|习题)?(?:答|答案|解答)|(?:view\s+|show\s+)?(?:practice\s+problem\s+)?(?:answer|solution))$/i.test(link.textContent?.trim() ?? '')
}

const allHeadings = 'h1,h2,h3,h4,h5,h6'

// An exercise can contain subordinate headings (a code listing, a part
// label or a nested TIP). Never cross into a sibling or numbered question.
export function owningExercise(link: Element, article: Element) {
  let owner: HTMLElement | null = null
  for (const el of article.querySelectorAll<HTMLElement>(allHeadings)) {
    if (el.closest('.bilingual-peer-pane,.bilingual-row-peer,.ignore-header')) continue
    if (el.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_PRECEDING) break
    const item = numberedHeading(headingLabel(el))
    if (item || (owner && el.tagName <= owner.tagName)) owner = item?.kind === 'exercise' ? el : null
  }
  return owner
}

function answerFor(el: HTMLElement) {
  const links = new Set<string>()
  const inspect = (item: Element) => {
    if (item.closest('.bilingual-peer-pane,.bilingual-row-peer')) return true
    if (item instanceof HTMLAnchorElement) {
      if (answerLink(item)) links.add(item.href)
    } else if (item !== el && (item.tagName <= el.tagName || numberedHeading(headingLabel(item)))) return false
    return true
  }
  outer: for (let node: Element | null = el; node; node = node.nextElementSibling) {
    if (node.matches(allHeadings + ',a[href]') && !inspect(node)) break
    for (const child of node.querySelectorAll(allHeadings + ',a[href]')) if (!inspect(child)) break outer
  }
  return links.size === 1 ? [...links][0] : undefined
}

// Keep links to legacy empty anchors. Never zip a list of answers to a
// list of anchors by position: the source can omit one or change the order.
export function headingEntries(el: HTMLElement, kind: Kind, numbers: string[]): Entry[] {
  const ids: string[] = []
  for (let prev = el.previousElementSibling; prev; prev = prev.previousElementSibling) {
    if (prev.matches('a[id]:empty')) ids.push(prev.id)
    else if (prev.matches('p, .book-anchor') && !prev.textContent?.trim() && prev.children.length &&
      Array.from(prev.children).every(n => n.matches('a[id]:empty'))) {
      ids.push(...Array.from(prev.children, n => n.id))
    } else break
  }
  const answer = kind === 'exercise' && numbers.length === 1 ? answerFor(el) : undefined
  const shared = numbers.length > 1 ? numbers.join(', ') : ''
  return numbers.map(n => {
    const matches = ids.filter(id => {
      const full = fromId(id, kind)
      return full && (key(full) === key(n) || key(short(full)) === key(n))
    })
    const id = matches.length === 1 ? matches[0] :
      numbers.length === 1 && ids.length === 1 && !/^(?:ans|ex|problem)-/i.test(ids[0]) ? ids[0] : el.id
    const full = fromId(id, kind)
    return { id, heading: el.id, number: n, shared, answer,
      full: full && key(short(full)) === key(n) ? full : n }
  })
}
