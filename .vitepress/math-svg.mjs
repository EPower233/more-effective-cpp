// KaTeX 0.19.1 starts the reinforcing stroke in tall floor signs with
// two moveto commands. Browsers ignore the rest of an invalid path.
// Limit the repair to this geometry, leaving the TeX source untouched.
export function normalizeFloorPaths(html) {
  if (!html.includes('MM319')) return html
  return html.replace(/(<path d="M319 602 V0 H403 V602 [^"]*?H319z\s+)MM(?=319 602 V0 H403 V602 )/g, '$1M')
}

// Vite also loads the renderer on demand for answer previews. Correct just
// the shipped module in memory. Leave node_modules and the lockfile alone.
export function normalizeKatexLibrary(source) {
  const stroke = 'H319z\\nMM319 602 V0 H403 V602 v'
  return source.includes(stroke)
    ? source.replaceAll(stroke, 'H319z\\nM319 602 V0 H403 V602 v')
    : source
}
