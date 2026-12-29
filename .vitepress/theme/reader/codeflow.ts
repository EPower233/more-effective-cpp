// Reuse the printed numbers, including non-1 starts. Moving labels must not
// change the code text, its highlighting, or the clipboard representation.
function numberLines(scope: ParentNode) {
  for (const box of scope.querySelectorAll<HTMLElement>('.vp-doc div.line-numbers-mode:not([data-code-lines])')) {
    const rows = box.querySelectorAll<HTMLElement>(':scope > pre.shiki > code > .line')
    const labels = box.querySelectorAll(':scope > .line-numbers-wrapper > .line-number')
    if (!rows.length || rows.length !== labels.length) continue
    rows.forEach((row, index) => { row.dataset.readerN = labels[index].textContent ?? '' })
    box.setAttribute('data-code-lines', '')
  }
}

// When disabled the observer is disconnected. Split panes and SPA chapters
// may arrive after the main page. Only inspect subtrees that contain code.
export function followCode() {
  numberLines(document)
  const observer = new MutationObserver(entries => {
    for (const e of entries) for (const node of e.addedNodes) {
      if (!(node instanceof HTMLElement)) continue
      if (node.matches('pre.shiki, .line-numbers-mode, .line-numbers-wrapper')) {
        numberLines(node.parentElement ?? node)
      } else if (node.querySelector('pre.shiki')) numberLines(node)
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  return () => observer.disconnect()
}
