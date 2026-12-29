import { normalizeKatexLibrary } from './math-svg.mjs'
import { resolve } from 'node:path'
import { safeTeekStorage } from './teek-storage.mjs'
import { readerPalette } from './teek-palette.mjs'

export function readerKit(root: string, base: string, title: string) {
  const scope = 'reading:' + base + ':' + title
  const appearance = { storageKey: scope + ':appearance' }
  // Read the old, shared mode only for a project with an existing reader
  // preference. Never run author-supplied strings as part of the inline JS.
  const quote = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c')
  const transformHtml = (html: string) => {
    const start = 'const d=document.documentElement,k=' + quote(appearance.storageKey) +
      ',f=localStorage.getItem(' + quote(scope) + ');' +
      'if(f&&!localStorage.getItem(k)){const old=localStorage.getItem("vitepress-theme-appearance");' +
      'if(["light","dark","auto"].includes(old))localStorage.setItem(k,old)};'
    const restore = 'if(f){try{const [s,r,l,h,w,c]=JSON.parse(f);' +
      'if(c&&!d.classList.contains("dark"))d.setAttribute("data-book-cream","");' +
      'if(r===true)d.classList.add("reader-serif");' +
      'if(Number.isInteger(s)&&s>=-2&&s<=6)d.style.setProperty("--reader-adjust",s+"px");' +
      'if(["compact","wide","standard"].includes(w))d.dataset.bookWidth=w;' +
      'if([1.58,1.75,1.86,2.12].includes(h))d.style.setProperty("--reader-leading",h);' +
      'else if(l===true)d.style.setProperty("--reader-leading","2.12")}catch{}}'
    return html.replace(/<script id="check-dark-mode">([\s\S]*?)<\/script>/, (_, body: string) =>
      '<script id="check-dark-mode">try{' + start +
      body.replace(/(["\x27])vitepress-theme-appearance\1/g, () => 'k') + ';' + restore +
      '}catch{document.documentElement.classList.toggle("dark",matchMedia("(prefers-color-scheme: dark)").matches)}</script>')
  }
  return {
    appearance, transformHtml,
    plugin: {
      name: 'book-spotlight',
      enforce: 'pre' as const,
      // Teek 1.6.3 keeps closed popovers mounted with v-show. Repositioning
      // every hidden panel on each scroll forces repeated document layouts.
      // Opening, resizing and scrolling a visible panel still call update().
      transform(source: string, id: string) {
        const file = id.split(/[?#]/, 1)[0].replaceAll('\\', '/')
        // A Pages host shares localStorage across all its projects. Scope only
        // persistence keys, keeping Teek's CSS and same-page event bus intact.
        if (file.endsWith('/vitepress-theme-teek/es/composables/use-namespace.mjs')) {
          const prefix = 'const storageKey = (...key) => `${finalNamespace}:'
          if (!source.includes(prefix)) throw Error('Unrecognized Teek namespace')
          return source.replace(prefix, () => 'const storageKey = (...key) => ' + JSON.stringify(scope + ':') + ' + `${finalNamespace}:')
        }
        if (file.endsWith('/article-code-block/src/index.vue2.mjs')) {
          // Keep Teek's manual collapse. Give its generated div the same
          // focus, accessible state and activation keys as a native button.
          const setup = 'newArrowElement.classList.add(arrowClass);'
          const change = 'arrowDom.classList.toggle(foldClass);'
          if (!source.includes(setup) || !source.includes(change))
            throw Error('Unrecognized code folding controls in Teek')
          return source.replace(setup, setup + `
            newArrowElement.removeAttribute("aria-hidden");
            newArrowElement.setAttribute("role", "button");
            newArrowElement.tabIndex=0;
            const paneLang = item.closest("[lang]")?.getAttribute("lang") || document.documentElement.lang;
            newArrowElement.setAttribute("aria-label", /^zh/i.test(paneLang) ? "折叠或展开代码" : "Toggle code");
            newArrowElement.setAttribute("aria-expanded", "true");
            newArrowElement.addEventListener("keydown", (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (!e.repeat) newArrowElement.click();
              }
            });`)
            .replace(change, change + 'arrowDom.setAttribute("aria-expanded", String(!arrowDom.classList.contains(foldClass)));')
        }
        if (file.endsWith('/katex/dist/katex.mjs')) return normalizeKatexLibrary(source)
        if (file.endsWith('/vitepress-theme-teek/es/composables/use-storage.mjs')) return safeTeekStorage(source)
        if (file.endsWith('/vitepress-theme-teek/es/components/theme/theme-enhance/src/theme-color.vue2.mjs')) return readerPalette(source)
        if (!file.endsWith('/vitepress-theme-teek/es/composables/use-popover-size.mjs')) return
        const binding = 'useEventListener(() => window, "scroll", update);'
        if (!source.includes(binding) || !source.includes('const popoverEl = computed(')) return
        return source.replace(binding, 'useEventListener(() => window, "scroll", () => { if (popoverEl.value?.style?.display !== "none") update() });')
      },
      resolveId(id: string, importer?: string) {
        // Only the book button. Keep the nested question marks on hover.
        if (id === '../../../common/popover/src/index.vue2.mjs' &&
            importer?.split(/[?#]/, 1)[0].replaceAll('\\', '/').endsWith('/theme-enhance/src/index.vue2.mjs')) {
          return resolve(root, '.vitepress/theme/ThemePanel.vue')
        }
        if (id === './components/spotlight-hover.vue2.mjs' &&
            importer?.split(/[?#]/, 1)[0].replaceAll('\\', '/').endsWith('/theme-enhance/src/spotlight.vue2.mjs')) {
          return resolve(root, '.vitepress/theme/BookSpotlight.vue')
        }
      },
    }
  }
}

export function readerTitle(title: string, short?: string) {
  const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  if (!short || short === title) return escape(title)
  return '<span class="reader-full-name">' + escape(title) +
    '</span><span class="reader-short-name" title="' + escape(title) + '">' + escape(short) + '</span>'
}
