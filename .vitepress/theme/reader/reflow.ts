import './reflow.css'

// A display has one source of truth: the existing KaTeX DOM. Never parse
// or edit its TeX, MathML, accessible name, links or original visual layer.
// Add only a disposable, aria-hidden arrangement of its visual atoms.
const display = '.katex-display'
const base = '.katex-base,.base'
const strut = '.katex-strut,.strut'
const equationTag = '.katex-tag,.tag'
const exclude = '.book-viewer,.VPLocalSearchBox,pre,code,table,svg,[contenteditable=true],[data-no-reflow]'
const layer = 'reader-math-flow'

function span(name: string) {
  const el = document.createElement('span')
  el.className = name
  return el
}

function children(el: Element) {
  return Array.from(el.children) as HTMLElement[]
}

interface Piece {
  el: HTMLElement
  gap: HTMLElement | null
  width: number
  trim: number
  cost: number
  above: number
  below: number
}

interface Step {
  pieces: Piece[]
  // Width of the left side is measured using the pieces before this cell.
  align: number | null
}

interface Plan {
  frame: HTMLElement
  host: HTMLElement
  flow: HTMLElement
  tag?: HTMLElement
  steps: Step[]
  width: number
  em: number
}

const relation = /^[=<>≈≃≅≡≔≠≪≫≲≳≤≥≦≧∈∉∋⊂⊃⊆⊇∝∼→←↔⇒⇐⇔⟹⟸⟺]$/u
const additive = /^[+−±∓∪∩∨∧⊕⊖]$/u

// Keep KaTeX's nested boxes atomic. Literal parentheses are often *separate*
// mopen/mclose atoms, unlike \left ... \right, so count their nesting too.
// Only paired, ordinary vertical bars can form an absolute value here.
function pieces(atoms: HTMLElement[], split: number | null): Step | null {
  const parts: Piece[] = []
  let depth = 0
  let bar = ''
  let previous: HTMLElement | undefined
  let spaces: HTMLElement[] = []
  let operand = false
  let align: number | null = null
  let pending = false
  for (let i = 0; i < atoms.length; ++i) {
    const item = atoms[i]
    if (i === split) pending = true
    if (item.classList.contains('mspace')) {
      spaces.push(item)
      continue
    }
    if (!item.childNodes.length && item.className === 'mord' && !item.style.cssText) continue
    const symbol = item.textContent || ''
    const open = item.classList.contains('mopen')
    const close = item.classList.contains('mclose')
    const rel = item.classList.contains('mrel')
    const bin = item.classList.contains('mbin')
    const punct = item.classList.contains('mpunct')
    if (!open && !close && /^[|‖∣∥]$/.test(symbol)) {
      if (!item.matches('.mord') || (bar && bar !== symbol)) return null
      bar = bar ? '' : symbol
    }
    if (close) --depth
    if (depth < 0) return null

    let cost = 0
    if (!depth && !bar && operand && previous && !previous.matches('.mbin,.mrel,.mopen,.mop') && !close && !punct) {
      if (rel && relation.test(symbol)) cost = 2
      else if (bin && additive.test(symbol)) cost = 10
      else if (bin && /^[⋅×∗]$/.test(symbol)) cost = 28
      else if (!bin && !rel && previous.matches('.mpunct') && /^[,;]$/.test(previous.textContent || '')) cost = 20
      else if (item.matches('.text') && spaces.some(s => parseFloat(s.style.marginRight) >= 0.95)) cost = 16
    }
    if (pending) {
      // A blank left cell (or a new relation in the right cell) can share
      // the equation's alignment point. Never cut an arbitrary cell join.
      if (!parts.length || cost === 2) align = parts.length
      pending = false
    }
    if (!parts.length || cost) {
      if (parts.length >= 128) return null
      const el = span('reader-math-piece')
      const gap = spaces.length ? span('reader-math-gap') : null
      if (gap) el.append(gap)
      parts.push({ el, gap, cost, width: 0, trim: 0, above: 0, below: 0 })
      operand = false
    }
    const part = parts[parts.length - 1]
    const dest = part.gap && part.el.lastChild === part.gap ? part.gap : part.el
    for (const s of spaces) dest.append(s.cloneNode(true))
    spaces = []
    part.el.append(item.cloneNode(true))
    if (!rel && !bin && !punct && !open) operand = true
    if (open) ++depth
    previous = item
  }
  if (bar || depth || !operand || !parts.length) return null
  return { pieces: parts, align }
}

// KaTeX stores aligned material by column, not row. Accept only the simple
// right/left pair (or one column). A matrix, cases, array, alignment with
// side notes or an unfamiliar KaTeX layout must retain its original grid.
function aligned(table: HTMLElement, tex: string): Step[] | null {
  const cols = children(table)
  if (!cols.length || cols.length > 2 || !cols[0].matches('.col-align-r,.col-align-c') ||
      (cols.length === 2 && (!cols[0].matches('.col-align-r') || !cols[1].matches('.col-align-l')))) return null
  if (tex) {
    if (!/^\\begin\{(?:aligned|gathered)\}/.test(tex)) return null
  } else if (cols.length !== 2) return null

  const columns: HTMLElement[][][] = []
  for (const col of cols) {
    const list = col.querySelector(':scope > .vlist-t > .vlist-r:first-child > .vlist')
    if (!list || list.childElementCount > 32) return null
    const cells: HTMLElement[][] = []
    for (const cell of children(list)) {
      const [spacer, content] = children(cell)
      if (cell.childElementCount !== 2 || !spacer.matches('.pstrut') || !content.matches('.mord') ||
          content.style.cssText || content.childNodes.length !== content.children.length) return null
      cells.push(children(content))
    }
    if (!cells.length || (columns.length && cells.length !== columns[0].length)) return null
    columns.push(cells)
  }
  const steps: Step[] = []
  for (const [i, left] of columns[0].entries()) {
    const right = columns[1]?.[i]
    const line = pieces(right ? left.concat(right) : left, right ? left.length : null)
    if (!line) return null
    steps.push(line)
  }
  return steps
}

function inspect(frame: HTMLElement): Plan | null {
  const host = frame.querySelector<HTMLElement>(':scope > .katex')
  const html = host?.querySelector<HTMLElement>(':scope > .katex-html')
  if (!host || !html || frame.clientWidth < 100 || frame.matches('.leqno,.fleqn')) return null

  const bases: HTMLElement[] = []
  let label: HTMLElement | undefined
  let wrapped = frame.scrollWidth > frame.clientWidth + 1
  let edge = -Infinity
  for (const child of children(html)) {
    if (child.matches(base)) bases.push(child)
    else if (!label && child.matches(equationTag)) label = child
    else return null // includes explicit newlines
    // The book CSS can already have wrapped at a KaTeX base, just after
    // an operator. Detect this even when the scroller reports no overflow.
    if (!wrapped) {
      const box = child.getBoundingClientRect()
      if (box.left + 1 < edge) wrapped = true
      edge = box.right
    }
  }
  if (!wrapped || !bases.length || html.querySelector('a,button,[id],input,[tabindex]')) return null
  if (bases.some(b => b.childNodes.length !== b.childElementCount) || html.getElementsByTagName('span').length > 4096) return null
  const tex = (frame.dataset.tex || host.dataset.tex || frame.querySelector('annotation[encoding="application/x-tex"]')?.textContent || '').trim()
  if (/\\(?:nobreak|hphantom|vphantom|phantom|smash|llap|rlap|overlap|kern|mkern|hskip)\b/.test(tex)) return null
  const atoms = bases.flatMap(el => children(el).filter(n => !n.matches(strut)))
  if (!atoms.length || atoms.length > 768) return null

  const table = atoms.length === 1 && atoms[0].matches('.mord') && atoms[0].childElementCount === 1
    ? atoms[0].querySelector<HTMLElement>(':scope > .mtable') : null
  let steps: Step[] | null
  if (table) {
    steps = aligned(table, tex)
  } else {
    const line = pieces(atoms, null)
    steps = line ? [line] : null
  }
  if (!steps || (!label && steps.length === 1 && steps[0].pieces.length === 1)) return null

  const style = getComputedStyle(host)
  const frameStyle = getComputedStyle(frame)
  const width = frame.clientWidth - parseFloat(frameStyle.paddingLeft) - parseFloat(frameStyle.paddingRight)
    - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 3
  const em = parseFloat(style.fontSize)
  if (!(width > 5 * em)) return null
  const flow = span(layer + ' reader-math-measure')
  flow.setAttribute('aria-hidden', 'true')
  for (const step of steps) for (const p of step.pieces) flow.append(p.el)
  let tag: HTMLElement | undefined
  if (label) {
    tag = span('reader-math-number')
    const clone = label.cloneNode(true) as HTMLElement
    for (const child of children(clone)) if (child.matches(strut)) child.remove()
    tag.append(clone)
    flow.append(tag)
  }
  return { frame, host, flow, tag, steps, width, em }
}

interface Line {
  pieces: Piece[]
  indent: number
  width: number
}

// Minimize line count and awkward whitespace. Prefer a relation at the
// start of a continuation to a plus/minus, then to a weaker breakpoint.
function wrap(step: Step, width: number, em: number, anchor: number): Line[] | null {
  const parts = step.pieces
  const n = parts.length
  const lhs = step.align == null ? 0 : leftSide(step)
  const first = step.align == null ? 0 : Math.max(0, anchor - lhs)
  const cost = Array<number>(n + 1).fill(Infinity)
  const next = Array<number>(n)
  const indents = Array<number>(n)
  const sizes = Array<number>(n)
  cost[n] = 0
  for (let i = n - 1; i >= 0; --i) {
    let length = -parts[i].trim
    const indent = i === 0 ? first : parts[i].cost === 2 ? Math.min(anchor, width * .24) : 1.15 * em
    for (let end = i + 1; end <= n; ++end) {
      length += parts[end - 1].width
      if (length > width) break
      const pad = Math.min(indent, width - length)
      const space = 1 - (length + pad) / width
      const score = cost[end] + 30 + parts[i].cost + space ** 2 * (end === n ? 14 : 32)
        + (indent - pad) / em * 2
      if (score < cost[i]) {
        next[i] = end
        indents[i] = pad
        sizes[i] = length
        cost[i] = score
      }
    }
  }
  if (!Number.isFinite(cost[0])) return null
  const lines: Line[] = []
  for (let i = 0; i < n; i = next[i]) {
    lines.push({ pieces: parts.slice(i, next[i]), width: sizes[i], indent: indents[i] })
  }
  return lines
}

function leftSide({ pieces, align }: Step) {
  if (!align) return 0
  return pieces.slice(0, align).reduce((w, p) => w + p.width, 0) - pieces[0].trim + pieces[align].trim
}

// KaTeX's original strut describes a whole base (sometimes the entire
// alignment). Keep just the space required by scripts, limits and fractions
// that extend outside each piece's new inline box.
function measurePiece(part: Piece, range: Range) {
  const box = part.el.getBoundingClientRect()
  part.width = box.width
  part.trim = part.gap?.getBoundingClientRect().width || 0
  if (!part.el.querySelector('.vlist,.delimsizing,svg')) return
  function include(rect: DOMRect) {
    if (!rect.width || !rect.height) return
    part.above = Math.max(part.above, box.top - rect.top)
    part.below = Math.max(part.below, rect.bottom - box.bottom)
  }
  const walker = document.createTreeWalker(part.el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.replace(/[\s\u200b]/g, '')) continue
    range.selectNodeContents(walker.currentNode)
    include(range.getBoundingClientRect())
  }
  for (const svg of part.el.querySelectorAll('svg')) include(svg.getBoundingClientRect())
}

function measure(plan: Plan) {
  // A late or disabled stylesheet should never expose two copies.
  if (getComputedStyle(plan.flow).visibility !== 'hidden') return null
  const { steps, width, em } = plan
  const range = document.createRange()
  let anchor = 0
  for (const step of steps) {
    for (const part of step.pieces) measurePiece(part, range)
    const lhs = leftSide(step)
    if (lhs <= width * .4) anchor = Math.max(anchor, lhs)
  }
  const lines: Line[] = []
  for (const step of steps) {
    const group = wrap(step, width, em, anchor)
    if (!group) return null
    lines.push(...group)
  }
  return { lines, tagWidth: plan.tag?.getBoundingClientRect().width || 0 }
}

function paint(plan: Plan, lines: Line[], tagWidth: number) {
  const { flow, tag, em, width } = plan
  const widest = Math.max(...lines.map(line => line.width + line.indent))
  const left = Math.max(0, (width - widest) / 2)
  const body = document.createDocumentFragment()
  let last!: HTMLElement
  for (const line of lines) {
    last = span('reader-math-line')
    last.style.paddingInlineStart = (left + line.indent) / em + 'em'
    const above = Math.max(...line.pieces.map(p => p.above))
    const below = Math.max(...line.pieces.map(p => p.below))
    last.style.paddingBlock = (above / em + .18) + 'em ' + (below / em + .18) + 'em'
    for (const p of line.pieces) last.append(p.el)
    body.append(last)
  }
  if (tag) {
    const tail = lines[lines.length - 1]
    if (left + tail.indent + tail.width + em + tagWidth <= width) last.append(tag)
    else body.append(tag)
  }
  flow.replaceChildren(body)
  flow.classList.remove('reader-math-measure')
  plan.frame.dataset.readerReflow = ''
}

function reset(frame: HTMLElement) {
  frame.querySelector(':scope > .katex > .' + layer)?.remove()
  delete frame.dataset.readerReflow
}

// Batch reads and writes, including the final guard against font rounding
// and theme-specific styles. If *any* line fails, keep the original scroll.
function layout(frames: HTMLElement[]) {
  for (const frame of frames) if (frame.hasAttribute('data-reader-reflow')) reset(frame)
  const plans = frames.map(inspect).filter((p): p is Plan => !!p)
  for (const { flow, host } of plans) host.append(flow)
  const measured = plans.map(measure)
  plans.forEach((plan, i) => {
    const result = measured[i]
    if (result) paint(plan, result.lines, result.tagWidth)
    else plan.flow.remove()
  })
  const failed = plans.filter(({ flow, frame }) => flow.isConnected &&
    (!flow.offsetHeight || frame.scrollWidth > frame.clientWidth + 1))
  for (const { frame } of failed) reset(frame)
}

export function installFormulaReflow(root: HTMLElement): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {}
  const frames = new Map<HTMLElement, { width: number, size: string }>()
  const pending = new Set<HTMLElement>()
  // Prioritize the viewport when resizing a chapter of several hundred
  // displays. A small batch also limits the cost of synchronous layout.
  const nearby = new Set<HTMLElement>()
  const visible = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) {
      const frame = entry.target as HTMLElement
      if (entry.isIntersecting && frames.has(frame)) nearby.add(frame)
      else nearby.delete(frame)
    }
  }, { rootMargin: '480px 0px' })
  let tick = 0
  let stopped = false

  function schedule() {
    if (!stopped && !tick && pending.size) tick = requestAnimationFrame(run)
  }

  function run() {
    tick = 0
    const batch: HTMLElement[] = []
    for (const pool of [nearby, pending]) {
      for (const frame of pool) {
        if (batch.length >= 12) break
        if (pending.delete(frame) && frame.isConnected && root.contains(frame)) batch.push(frame)
      }
    }
    layout(batch)
    schedule()
  }

  function refresh() {
    if (stopped) return
    for (const frame of frames.keys()) pending.add(frame)
    schedule()
  }

  const resize = new ResizeObserver(entries => {
    for (const entry of entries) {
      const frame = entry.target as HTMLElement
      const state = frames.get(frame)
      if (!state) continue
      const width = entry.contentRect.width
      const size = getComputedStyle(frame).fontSize
      // The new rows change height. That is not a reason to start over.
      if (state.width !== width || state.size !== size) pending.add(frame)
      state.width = width
      state.size = size
    }
    schedule()
  })

  function track(frame: HTMLElement) {
    if (!root.contains(frame) || frame.closest(exclude)) {
      if (frames.delete(frame)) {
        resize.unobserve(frame)
        visible?.unobserve(frame)
        nearby.delete(frame)
        pending.delete(frame)
        reset(frame)
      }
    } else if (!frames.has(frame)) {
      frames.set(frame, { width: -1, size: '' })
      resize.observe(frame)
      visible?.observe(frame)
    } else {
      pending.add(frame)
    }
  }

  function scan(node: Element) {
    if (node.matches(display)) track(node as HTMLElement)
    else for (const frame of node.querySelectorAll<HTMLElement>(display)) track(frame)
  }

  const changes = new MutationObserver(records => {
    for (const record of records) {
      const target = record.target
      if (!(target instanceof Element) || target.closest('.' + layer)) continue
      const frame = target.closest<HTMLElement>(display)
      for (const child of [...record.addedNodes, ...record.removedNodes]) {
        if (!(child instanceof Element) || child.classList.contains(layer)) continue
        if (frame) track(frame)
        else scan(child)
      }
    }
    schedule()
  })
  // Navigation progress, paper color and dark mode also change <html>.
  // Inherited text colors already follow the theme without any DOM writes.
  function fontPreferences() {
    const html = document.documentElement
    return [
      html.style.getPropertyValue('--reader-adjust'), html.style.fontSize,
      html.classList.contains('reader-serif'), html.lang,
    ].join('|')
  }
  let fontKey = fontPreferences()
  const preferences = new MutationObserver(() => {
    const key = fontPreferences()
    if (key !== fontKey) {
      fontKey = key
      refresh()
    }
  })
  preferences.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'lang'] })
  changes.observe(root, { subtree: true, childList: true })
  scan(root)
  document.fonts?.addEventListener('loadingdone', refresh)
  return () => {
    stopped = true
    resize.disconnect()
    visible?.disconnect()
    nearby.clear()
    preferences.disconnect()
    changes.disconnect()
    cancelAnimationFrame(tick)
    document.fonts?.removeEventListener('loadingdone', refresh)
    for (const frame of frames.keys()) reset(frame)
    pending.clear()
    frames.clear()
  }
}
