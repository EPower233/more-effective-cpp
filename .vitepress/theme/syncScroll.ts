export interface NamedLandmark { id: string; zh: string; en: string }
export interface Alignment {
  landmarks: NamedLandmark[]
  fragments: Record<string, string>
}
type Language = 'zh' | 'en'
type AnchorPair = { yL: number; yR: number }
const HEADINGS = 'h1,h2,h3,h4,h5,h6'
const READING_INSET = 12
const PRIORITY = ['fragment:', 'pair:', 'named:', 'id:', 'literal:']

export function hashFor(id: string) {
  return '#' + encodeURIComponent(id).replace(/\*/g, '%2A')
}

function labelKey(text: string) {
  return text.normalize('NFC').replace(/\u200b/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function anchorLabel(el: HTMLElement) {
  let label: Element | null = el
  if (el.tagName === 'LI') {
    label = el.querySelector(':scope > a:first-child, :scope > strong:first-child, :scope > p:first-child > a:first-child, :scope > p:first-child > strong:first-child')
  } else if (el.classList.contains('github-alert')) {
    label = el.querySelector(':scope > .custom-block-title')
  }
  return labelKey(label?.textContent ?? '')
}

// Keep the original ID for matching and for links copied from the peer page.
// Its live DOM IDs must never steal the primary article's hash or SVG references.
export function isolatePeerIds(root: HTMLElement) {
  const ids = new Map<string, string>()
  const taken = new Set<string>()
  for (const el of root.querySelectorAll<HTMLElement>('[id]')) {
    if (!el.id) continue
    let id = 'bilingual-peer-' + el.id
    while (document.getElementById(id) || taken.has(id)) id = '_' + id
    taken.add(id)
    if (!ids.has(el.id)) ids.set(el.id, id)
    el.dataset.bilingualId = el.id
    el.id = id
  }
  for (const el of root.querySelectorAll('*')) {
    for (const attr of Array.from(el.attributes)) {
      if (/^(for|headers|aria-labelledby|aria-describedby|aria-controls|aria-owns)$/.test(attr.name)) {
        attr.value = attr.value.split(/\s+/).map(id => ids.get(id) ?? id).join(' ')
      } else if (el.localName !== 'a' && /^(href|xlink:href)$/.test(attr.name) && attr.value.startsWith('#')) {
        const id = ids.get(attr.value.slice(1))
        if (id) attr.value = '#' + id
      } else if (attr.value.includes('url(#')) {
        attr.value = attr.value.replace(/url\(#([^)]+)\)/g, (raw, id) => ids.has(id) ? 'url(#' + ids.get(id) + ')' : raw)
      }
    }
  }
}

function unique<T>(map: Map<string, T | null>, key: string, value: T | null) {
  if (key) map.set(key, map.has(key) ? null : value)
}

// Both directions use the Chinese page's map. Explicit endpoints are reserved
// even when their counterpart is absent or ambiguous. Never guess by section number.
export function articleAnchors(root: HTMLElement, lang: Language, alignment: Alignment) {
  const fragments = new Map<string, string | null>()
  const names = new Map<string, string | null>()
  for (const [zh, en] of Object.entries(alignment.fragments)) {
    unique(fragments, lang === 'zh' ? zh : en, zh && en ? 'fragment:' + zh : null)
  }
  for (const item of alignment.landmarks) {
    unique(names, labelKey(item[lang]), item.id ? 'named:' + item.id : null)
  }
  const anchors = new Map<string, HTMLElement | null>()
  const elements = root.querySelectorAll<HTMLElement>(HEADINGS + ',li,.github-alert,[id],[data-pair]')
  for (const el of elements) {
    if (el.closest('.bilingual-row-peer')) continue
    const id = el.dataset.bilingualId ?? el.id
    if (fragments.has(id)) {
      const key = fragments.get(id)
      if (key) unique(anchors, key, el)
      continue
    }
    if (el.hasAttribute('data-pair')) {
      const key = el.dataset.pair?.trim()
      if (key) unique(anchors, 'pair:' + key, el)
      continue
    }
    if (names.size && el.matches(HEADINGS + ',li,.github-alert')) {
      const label = anchorLabel(el)
      if (names.has(label)) {
        const key = names.get(label)
        if (key) unique(anchors, key, el)
        continue
      }
    }
    // Footnote counters restart on every page and often differ by edition.
    if (id && !el.closest('svg,.footnotes,.footnote-ref') && !/^(?:fn(?:ref)?-?)?_?\d+(?:[-.:]\d+)*$/i.test(id)) {
      unique(anchors, 'id:' + id, el)
    }
  }
  return anchors
}

// An identical long code sample or display formula can refine scrolling. Keep
// these out of passageRows: identical notation says nothing about nearby prose.
function scrollMarks(root: HTMLElement, lang: Language, alignment: Alignment) {
  const anchors = articleAnchors(root, lang, alignment)
  for (const el of root.querySelectorAll<HTMLElement>('pre, .katex-display')) {
    if (el.closest('.bilingual-row-peer,.footnotes,.book-margin-note,[data-pair]')) continue
    const code = el.matches('pre')
    const text = (code ? el.querySelector('code')?.textContent :
      el.dataset.tex ?? el.querySelector('annotation[encoding="application/x-tex"]')?.textContent)?.trim()
    if (!text || text.length < (code ? 40 : 20)) continue
    unique(anchors, 'literal:' + el.localName + ':' + text, el)
  }
  return anchors
}

// VitePress wraps rendered Markdown in a single anonymous div. Validate the
// entire sequence before changing the layout. Free text, duplicate keys,
// unmarked or missing blocks and a different order all keep the old reader.
export function passageRows(root: HTMLElement, lang: Language, alignment: Alignment) {
  if (root.querySelector('.book-margin-note,.footnotes,.footnote-ref')) return
  const anchors = articleAnchors(root, lang, alignment)
  const keys = new Map<HTMLElement, string>()
  for (const [key, el] of anchors) if (el) keys.set(el, key)
  let parent = root
  while (parent.children.length === 1 && parent.firstElementChild?.matches('div:not([id]):not([data-pair])')) {
    if ([...parent.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())) return
    parent = parent.firstElementChild as HTMLElement
  }
  const rows: { key: string; el: HTMLElement }[] = []
  for (const node of parent.childNodes) {
    if (node.nodeType === Node.COMMENT_NODE || (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim())) continue
    if (!(node instanceof HTMLElement)) return
    const key = keys.get(node)
    if (!key || (!node.hasAttribute('data-pair') && !node.matches(HEADINGS) && !key.startsWith('fragment:'))) return
    rows.push({ key, el: node })
  }
  if (rows.some(row => !row.el.matches(HEADINGS))) return { parent, rows }
}

// Keep the primary nodes, IDs and Vue bindings intact. Insert only the already
// isolated static peer blocks. CSS grid shares row height on desktop and uses
// the same DOM order for small screens, text scaling and delayed image loads.
export function pairPassages(primary: HTMLElement, peer: HTMLElement, english: boolean, alignment: Alignment, peerUrl: string) {
  const main = passageRows(primary, english ? 'en' : 'zh', alignment)
  const other = passageRows(peer, english ? 'zh' : 'en', alignment)
  if (!main || !other || main.rows.length !== other.rows.length ||
      main.rows.some(({ key }, i) => key !== other.rows[i].key)) return
  const page = new URL(peerUrl, location.origin)
  for (const link of peer.querySelectorAll<HTMLAnchorElement>('a[href]:not([download]):not([target])')) {
    const url = new URL(link.href, page)
    if (url.origin !== page.origin || pathKey(url.pathname) !== pathKey(page.pathname)) continue
    const dest = findFragment(peer, url.hash)
    if (!dest) continue
    const row = other.rows.findIndex(row => row.el === dest)
    // Prefer a shareable primary hash. A peer-only footnote still needs its
    // own (isolated) target in the current view.
    link.href = hashFor(main.rows[row]?.el.id || dest.id)
  }
  const copies = other.rows.map(({ el }, i) => {
    const wrapper = document.createElement('div')
    wrapper.className = 'bilingual-row-peer bilingual-peer-pane'
    wrapper.lang = peer.lang
    wrapper.append(el)
    main.rows[i].el.after(wrapper)
    return wrapper
  })
  main.parent.classList.add('bilingual-rows')
  document.documentElement.classList.add('bilingual-paired')
  return () => {
    for (const wrapper of copies) wrapper.remove()
    main.parent.classList.remove('bilingual-rows')
    document.documentElement.classList.remove('bilingual-paired')
  }
}

export function findFragment(root: HTMLElement, hash: string) {
  if (hash.length < 2) return null
  try {
    const id = CSS.escape(decodeURIComponent(hash.slice(1)))
    const selector = root.classList.contains('bilingual-peer-pane') ? '[data-bilingual-id="' + id + '"]' : '#' + id
    const matches = root.querySelectorAll<HTMLElement>(selector)
    return matches.length === 1 ? matches[0] : null
  } catch {
    return null
  }
}

export function readingTarget(root: HTMLElement, split: boolean, offset: number, includeProse = false) {
  const top = split ? root.getBoundingClientRect().top + READING_INSET : offset
  const bottom = split ? root.getBoundingClientRect().bottom : window.innerHeight
  // A primary hash is never an instruction to jump an independently read peer.
  const hashTarget = !root.classList.contains('bilingual-peer-pane') && findFragment(root, location.hash)
  const scroll = split ? root.scrollTop : window.scrollY
  if (hashTarget) {
    const rect = hashTarget.getBoundingClientRect()
    if (rect.bottom >= top - 3 && rect.top < bottom) return hashTarget
  }
  if (!scroll) return null
  let current: HTMLElement | null = null
  // Local view changes can retain an unmarked paragraph in the same document.
  // Such paragraphs never enter the cross-language landmark map.
  const prose = includeProse ? ',p,figure,blockquote,li,pre,table' : ''
  for (const el of root.querySelectorAll<HTMLElement>(HEADINGS + ',[data-pair],p[id],div[id],section[id],figure[id],blockquote[id],li[id],pre[id],table[id]' + prose)) {
    if (el.closest('.bilingual-row-peer,svg,.katex,.book-margin-note') || !el.getClientRects().length) continue
    if (!el.id && el.matches('p:only-child') && el.parentElement?.matches('div[id],div[data-pair]')) continue
    if (el.getBoundingClientRect().top > top + 24) break
    current = el
  }
  return current
}

export function position(pane: HTMLElement, el: HTMLElement) {
  return pane.scrollTop + el.getBoundingClientRect().top - pane.getBoundingClientRect().top - READING_INSET
}

// In the same passage, retain the position inside a long block when a column
// changes width. Never project this fraction onto unrelated prose.
export function withinBlock(pane: HTMLElement, el: HTMLElement, split: boolean, offset: number) {
  // VitePress scrolls past a heading's top padding. A linked heading still
  // denotes its start, not a partially read block of text.
  if (el.matches(HEADINGS)) return 0
  const rect = el.getBoundingClientRect()
  const top = split ? pane.getBoundingClientRect().top + READING_INSET : offset
  return rect.top < top && rect.bottom > top ? (top - rect.top) / rect.height : 0
}

function insertPair(pairs: AnchorPair[], yL: number, yR: number) {
  const i = pairs.findIndex(pair => pair.yL >= yL)
  if (i > 0 && yL > pairs[i - 1].yL + 1 && yL < pairs[i].yL - 1 &&
      yR > pairs[i - 1].yR + 1 && yR < pairs[i].yR - 1) {
    pairs.splice(i, 0, { yL, yR })
  }
}

// Snapshot while both the old route and its layout still exist. Use only a
// verified target for a new hash. Between landmarks preserve relative progress
// without inventing a correspondence between unmarked paragraphs.
export function editionPosition(source: HTMLElement, lang: Language, alignment: Alignment, offset: number,
  split: boolean, peer: HTMLElement | null, linked: boolean) {
  const target = lang === 'zh' ? 'en' : 'zh'
  const origin = peer ?? source
  const at = (el: HTMLElement) => split ? position(origin, el) : window.scrollY + el.getBoundingClientRect().top - offset
  const progress = split ? origin.scrollTop : window.scrollY
  const length = split ? origin.scrollHeight : Math.max(1, at(origin) + origin.scrollHeight)
  const active = readingTarget(source, split, offset, true)
  const anchors = scrollMarks(source, lang, alignment)
  const activeKey = linked && active && [...anchors].find(([, el]) => el === active)?.[0]
  const visible = peer && readingTarget(peer, true, 0, true)
  const progressInBlock = peer && visible ? withinBlock(peer, visible, true, 0) : 0
  const text = visible?.textContent?.trim()
  const marks = peer ? scrollMarks(peer, target, alignment) : anchors
  const points = new Map<string, number>()
  for (const [key, el] of marks) if (el && el.getClientRects().length) points.set(key, at(el))
  const peerKey = visible && [...marks].find(([, el]) => el === visible)?.[0]
  return (article: HTMLElement, inset: number) => {
    const dest = scrollMarks(article, target, alignment)
    const y = (el: HTMLElement) => window.scrollY + el.getBoundingClientRect().top - inset
    let match = (activeKey && dest.get(activeKey)) || (peerKey && dest.get(peerKey)) || null
    // Only compare text within the *same* edition, when expanding that pane.
    if (!match && visible && text) {
      const candidates = [...article.querySelectorAll<HTMLElement>(visible.localName)]
        .filter(el => el.textContent?.trim() === text)
      if (candidates.length === 1) match = candidates[0]
    }
    if (match) {
      const samePassage = visible && (match.textContent?.trim() === text || (peerKey && dest.get(peerKey) === match))
      return { match, top: y(match) + (samePassage ? progressInBlock * match.getBoundingClientRect().height : 0) }
    }
    const pairs = [{ yL: 0, yR: 0 }, { yL: length, yR: y(article) + article.scrollHeight }]
    for (const prefix of PRIORITY) {
      for (const [key, pos] of points) {
        const other = dest.get(key)
        if (other && key.startsWith(prefix)) insertPair(pairs, pos, y(other))
      }
    }
    return { match: null, top: interpolate(progress, pairs, true) }
  }
}

function buildAnchorPairs(left: HTMLElement, right: HTMLElement, matches: Map<HTMLElement, HTMLElement>): AnchorPair[] {
  const maxL = Math.max(0, left.scrollHeight - left.clientHeight)
  const maxR = Math.max(0, right.scrollHeight - right.clientHeight)
  const pairs: AnchorPair[] = [{ yL: 0, yR: 0 }, { yL: maxL, yR: maxR }]
  // Explicit pairs were inserted first. A shared ID can only subdivide an
  // existing interval, never displace a reviewed landmark or reverse scrolling.
  for (const [zh, en] of matches) {
    if (zh.getClientRects().length && en.getClientRects().length) insertPair(pairs, position(left, zh), position(right, en))
  }
  return pairs
}

function interpolate(y: number, pairs: AnchorPair[], fromLeft: boolean) {
  const s = fromLeft ? 'yL' : 'yR'
  const t = fromLeft ? 'yR' : 'yL'
  if (y <= 0) return 0
  for (let i = 1; i < pairs.length; i++) {
    const a = pairs[i - 1], b = pairs[i]
    if (y <= b[s]) return a[t] + (y - a[s]) / (b[s] - a[s]) * (b[t] - a[t])
  }
  return pairs[pairs.length - 1][t]
}

function pathKey(path: string) {
  try { path = decodeURIComponent(path) } catch { /* keep the literal path */ }
  return path.replace(/\/index(?:\.html)?$/, '/').replace(/\.html$/, '')
}

export function initBilingualSync(
  left: HTMLElement,
  right: HTMLElement,
  leftUrl: string,
  rightUrl: string,
  alignment: Alignment,
  primary: HTMLElement,
  initialTarget: HTMLElement | null,
) {
  const zh = scrollMarks(left, 'zh', alignment)
  const en = scrollMarks(right, 'en', alignment)
  const matches = new Map<HTMLElement, HTMLElement>()
  for (const prefix of PRIORITY) {
    for (const [key, source] of zh) {
      const dest = en.get(key)
      if (source && dest && key.startsWith(prefix)) matches.set(source, dest)
    }
  }
  const reverse = new Map([...matches].map(([l, r]) => [r, l]))
  const peerOf = (pane: HTMLElement, source: HTMLElement) => (pane === left ? matches : reverse).get(source)
  let pairs = buildAnchorPairs(left, right, matches)
  let active: HTMLElement | null = null
  let linked = true
  let pinned: { pane: HTMLElement; target: HTMLElement } | null = null
  let jumpFrame = 0
  let scrollFrame = 0

  function align(pane: HTMLElement, target?: HTMLElement) {
    if (!linked) return
    const other = pane === left ? right : left
    const peer = target && peerOf(pane, target)
    other.scrollTop = peer ? position(other, peer) : interpolate(pane.scrollTop, pairs, pane === left)
  }

  function moveTo(pane: HTMLElement, target: HTMLElement | null) {
    active = null
    pinned = target ? { pane, target } : null
    window.scrollTo({ top: 0, behavior: 'instant' })
    pane.scrollTop = target ? position(pane, target) : 0
    align(pane, target ?? undefined)
  }

  // VitePress scrolls the outer window in its next animation frame. Wait for
  // that write before positioning the inner pane (also for keyboard search).
  function followHash() {
    cancelAnimationFrame(jumpFrame)
    jumpFrame = requestAnimationFrame(() => {
      jumpFrame = requestAnimationFrame(() => {
        const target = findFragment(primary, location.hash)
        if (target || !location.hash) moveTo(primary, target)
      })
    })
  }

  // Repeating the same search result or outline link emits no hashchange.
  function repeatLink(event: MouseEvent) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest('.reader-top')) {
      moveTo(primary, null)
      return
    }
    const link = event.target instanceof Element && event.target.closest('a[href]')
    if (!link || link.closest('.vp-raw, [download], [target]') || !(link instanceof HTMLAnchorElement)) return
    if (link.hash && link.href === location.href) followHash()
  }

  function bindPane(pane: HTMLElement, article: string) {
    const page = new URL(article, location.origin)
    const handled = new Map<HTMLAnchorElement, HTMLElement>()
    for (const link of pane.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      if (link.closest('.vp-raw') || link.hasAttribute('target') || link.hasAttribute('download')) continue
      const url = new URL(link.getAttribute('href')!, page)
      if (url.origin !== page.origin || pathKey(url.pathname) !== pathKey(page.pathname)) continue
      const target = findFragment(pane, url.hash)
      if (!target) continue
      handled.set(link, target)
      link.classList.add('vp-raw')
    }
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest('a')
      const target = link && handled.get(link)
      if (!target) return
      event.preventDefault()
      const mainTarget = pane === primary ? target : peerOf(pane, target)
      if (mainTarget?.id && (pane === primary || linked)) {
        const hash = hashFor(mainTarget.id)
        if (location.hash !== hash) history.pushState({}, '', hash)
      }
      moveTo(pane, target)
    }
    const activate = () => {
      pinned = null
      active = pane
    }
    const onScroll = () => {
      if (active !== pane) return
      cancelAnimationFrame(scrollFrame)
      scrollFrame = requestAnimationFrame(() => { if (active === pane) align(pane) })
    }
    const events = ['wheel', 'pointerdown', 'touchstart', 'keydown']
    for (const event of events) pane.addEventListener(event, activate, { passive: true })
    pane.addEventListener('scroll', onScroll, { passive: true })
    pane.addEventListener('click', onClick)
    return () => {
      for (const event of events) pane.removeEventListener(event, activate)
      pane.removeEventListener('scroll', onScroll)
      pane.removeEventListener('click', onClick)
      for (const link of handled.keys()) link.classList.remove('vp-raw')
    }
  }

  const cleanLeft = bindPane(left, leftUrl)
  const cleanRight = bindPane(right, rightUrl)
  if (initialTarget) moveTo(primary, initialTarget)
  else align(primary)
  window.addEventListener('hashchange', followHash)
  document.addEventListener('click', repeatLink, true)
  const observer = new ResizeObserver(() => {
    pairs = buildAnchorPairs(left, right, matches)
    if (pinned) moveTo(pinned.pane, pinned.target)
    else align(active ?? primary)
  })
  for (const pane of [left, right]) {
    observer.observe(pane)
    for (const child of Array.from(pane.children)) observer.observe(child)
  }

  return {
    followHash,
    setLinked(value: boolean) {
      linked = value
      pinned = null
      if (linked) align(active ?? primary)
    },
    dispose() {
      cancelAnimationFrame(scrollFrame)
      cancelAnimationFrame(jumpFrame)
      window.removeEventListener('hashchange', followHash)
      document.removeEventListener('click', repeatLink, true)
      observer.disconnect()
      cleanLeft()
      cleanRight()
    },
  }
}
