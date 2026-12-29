import { findEntries, headingEntries, headingLabel, numberedHeading, type Entry } from './guide'

// Read a built HTML page, never a search endpoint, an external site, or the
// editor's Markdown. Parse in an inert template; none of its nodes are mounted.
async function article(url: URL, base: string, signal: AbortSignal) {
  if (url.origin !== location.origin || !url.pathname.startsWith(base) || !url.hash ||
    /%(?:2f|5c|2e)/i.test(url.pathname) || url.username || url.password) return
  const selector = '.VPDoc .main .vp-doc'
  if (url.pathname === location.pathname && url.search === location.search) return document.querySelector(selector)
  if (url.search || !/^https?:$/.test(url.protocol)) return
  if (url.pathname.endsWith('/')) url.pathname += 'index.html'
  else if (!url.pathname.endsWith('.html')) {
    if (/\.[^/]+$/.test(url.pathname)) return
    url.pathname += '.html'
  }
  const response = await fetch(url, { signal, mode: 'same-origin', redirect: 'error' })
  if (!response.ok || !/^text\/html\b/i.test(response.headers.get('content-type') ?? '')) return
  const page = document.createElement('template')
  page.innerHTML = await response.text()
  const articles = page.content.querySelectorAll(selector)
  return articles.length === 1 ? articles[0] : undefined
}

const allowed = new Set('p strong b em i sup sub code pre br blockquote ul ol li dl dt dd div span h3 h4 h5 h6 table thead tbody tfoot tr td th caption figure figcaption'.split(' '))

// Rebuild plain structure with no source attributes or clickable links. Reuse
// only the original TeX, never source-generated styles, SVG or embedded HTML.
async function excerpt(heading: HTMLElement, signal: AbortSignal, url: URL, base: string) {
  const result = document.createDocumentFragment()
  const formulas: { tex: string; displayMode: boolean; host: HTMLElement }[] = []
  function copy(node: Node, parent: HTMLElement | DocumentFragment) {
    if (node.nodeType === Node.TEXT_NODE) parent.append(node.textContent ?? '')
    if (!(node instanceof Element) || node.matches('.bilingual-peer-pane,.header-anchor,.ignore-header,button,script,style,template,iframe,object,embed,form,input,textarea,select,[hidden]')) return
    if (node.matches('.katex-display,.katex')) {
      const tex = node.getAttribute('data-tex') ?? node.querySelector('annotation[encoding="application/x-tex"]')?.textContent
      if (!tex) throw new Error('Missing TeX')
      const host = document.createElement('span')
      formulas.push({ tex, host, displayMode: node.matches('.katex-display') })
      parent.append(host)
      return
    }
    if (node.matches('img')) {
      const src = node.getAttribute('src')
      if (!src) throw new Error('No original image')
      const ref = new URL(src,url)
      // Only show a local book plate. Never copy event handlers, source
      // markup, URLs from styles, srcset, active SVG or credentialed URLs.
      if (ref.origin !== location.origin || ref.search || ref.username || ref.password ||
          !ref.pathname.startsWith(base + 'figures/') || /%(?:2f|5c|2e)/i.test(ref.pathname) ||
          !/\.(?:svg|png|jpe?g|webp|gif)$/i.test(ref.pathname)) throw new Error('Full answer required')
      const image = document.createElement('img')
      image.alt = node.getAttribute('alt') || ''
      image.loading = 'lazy'
      if (node.classList.contains('inline-glyph')) image.className = 'inline-glyph'
      image.src = ref.href
      parent.append(image)
      return
    }
    if (node.matches('svg,canvas,video,audio,math')) throw new Error('Open the full answer for this content')
    const wrapper = allowed.has(node.localName) ? document.createElement(node.localName) : parent
    if (wrapper instanceof HTMLTableCellElement) {
      for (const name of ['colspan','rowspan']) {
        const span=node.getAttribute(name)
        if (span && /^[1-9]\d?$/.test(span)) wrapper.setAttribute(name,span)
      }
      const scope=node.getAttribute('scope')
      if (scope && ['row','col','rowgroup','colgroup'].includes(scope)) wrapper.setAttribute('scope',scope)
    }
    if (wrapper instanceof HTMLTableElement) {
      const scroller = document.createElement('div')
      scroller.className = 'answer-table'
      scroller.append(wrapper)
      parent.append(scroller)
    } else if (wrapper !== parent) parent.append(wrapper)
    for (const child of node.childNodes) copy(child, wrapper)
  }
  for (let el = heading.nextElementSibling; el; el = el.nextElementSibling) {
    if (el.matches('.bilingual-peer-pane')) continue
    if (/^H[1-6]$/.test(el.tagName) && el.tagName <= heading.tagName) break
    const children = el.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')
    if (Array.from(children).some(h => h.tagName <= heading.tagName || numberedHeading(headingLabel(h)))) return
    copy(el, result)
  }
  if (formulas.length) {
    const { default: katex } = await import('katex')
    for (const { tex, host, displayMode } of formulas) {
      if (signal.aborted) return
      katex.render(tex, host, { displayMode, trust: false, maxSize: 50, throwOnError: true })
    }
  }
  if (result.textContent?.trim() || result.querySelector('img')) return result
}

export async function answerPreview(entry: Entry, base: string, signal: AbortSignal) {
  if (!entry.answer) return
  const url = new URL(entry.answer)
  const root = await article(url, base, signal)
  if (!root || signal.aborted) return
  const id = decodeURIComponent(url.hash.slice(1))
  const targets = root.querySelectorAll<HTMLElement>('#' + CSS.escape(id))
  if (targets.length !== 1 || targets[0].closest('.bilingual-peer-pane')) return
  let heading: HTMLElement | null = targets[0]
  if (heading.matches('a:empty')) {
    const parent = heading.closest('p,.book-anchor') ?? heading
    heading = parent.nextElementSibling as HTMLElement | null
    while (heading?.matches('a[id]:empty')) heading = heading.nextElementSibling as HTMLElement | null
  }
  if (!heading?.matches('h2[id],h3[id],h4[id],h5[id],h6[id]')) return
  const label = headingLabel(heading)
  const parsed = numberedHeading(label)
  if (parsed?.kind !== 'answer') return
  const entries = headingEntries(heading, 'answer', parsed.numbers)
  const matches = findEntries(entry.full, 'answer', entries)
  if (matches.length !== 1 || (matches[0].id !== id && heading.id !== id)) return
  const content = await excerpt(heading, signal, url, base)
  if (content) return { label, content }
}
