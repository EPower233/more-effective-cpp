import { fileURLToPath } from 'node:url'
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { DefaultTheme, UserConfig } from 'vitepress'
import footnote from 'markdown-it-footnote'
import { katex } from '@mdit/plugin-katex'
import htmlTableInline from './html-table-inline.mts'
import readableTables from './readable-tables.mts'
import alertTitleInline from './alert-title-inline.mts'
import headingLinks from './heading-links.mts'
import settings from './book-settings.json'
import { tokenizeBook } from './search-tokenizer'

const base = process.env.PAGES_BASE_PATH || '/'
const root = fileURLToPath(new URL('..', import.meta.url))
const leanMath = process.env.BOOK_MATH_HTML === '1'

const zhSearch = {
  translations: {
    button: { buttonText: '搜索', buttonAriaLabel: '搜索本书' },
    modal: {
      displayDetails: '显示详情', resetButtonTitle: '清空', backButtonTitle: '关闭搜索',
      noResultsText: '没有找到',
      footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' },
    },
  },
}

export const common: UserConfig = {
  base,
  head: [['link', { rel: 'icon', href: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#4058b4"/><path fill="#fff" d="M5 8q5-1 10 2v15q-5-3-10-2zm22 0q-5-1-10 2v15q5-3 10-2z"/><path fill="#7acfd0" d="M20 6h4v10l-2-2-2 2z"/></svg>') }]],
  async buildEnd(config) {
    // Deliberately keep all unapproved sources (including hidden comments)
    // out of the build. The allowlist belongs to the site, not frontmatter.
    const approved = (settings as { markdownDownloads?: string[] }).markdownDownloads ?? []
    const pages = new Set(config.pages)
    for (const name of approved) {
      const source = resolve(config.srcDir, name)
      if (!pages.has(name) || !name.endsWith('.md') || /[\\:#?]/.test(name) ||
          name.split('/').some(s => !s || s.startsWith('.')) || await realpath(source) !== source)
        throw new Error('Invalid Markdown download: ' + name)
      const target = resolve(config.outDir, 'reader-markdown', name)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, await readFile(source), { flag: 'wx' })
    }
  },
  outDir: process.env.BOOK_OUT_DIR,
  title: settings.title,
  // Vue normally compacts spaces in inline code just like prose. Preserve
  // literal data and algorithm indentation without changing the rest of the page.
  vue: { template: { compilerOptions: {
    isPreTag: tag => tag === 'pre' || tag === 'code',
    // MathML bypasses isPreTag. Keep line breaks and spacing for Copy LaTeX.
    nodeTransforms: [node => {
      if (node.type !== 1 || node.tag !== 'annotation' ||
          !node.props.some(p => p.type === 6 && p.name === 'encoding' && p.value?.content === 'application/x-tex')) return
      const text = node.children[0]
      if (text?.type === 2) text.content = text.loc.source
        .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"')
        .replaceAll('&#x27;', "'").replaceAll('&amp;', '&')
    }],
  } } },
  markdown: {
    math: false,
    lineNumbers: true,
    config(md) {
      md.use(katex, {
        output: leanMath ? 'html' : 'htmlAndMathml',
        throwOnError: true,
        transformer: (content) => content.replace(/^<([a-z]+)/i, '<$1 v-pre'),
        macros: {
          '\\lcm': '\\operatorname{lcm}',
        },
      })
      // Drop only parsed formula tokens when indexing. Source-wide dollar regexes
      // silently eat prices, shell variables and sample text between them.
      for (const name of ['math_inline', 'math_block']) {
        const render = md.renderer.rules[name]
        if (render) md.renderer.rules[name] = (tokens, i, options, env, self) => {
          if (env?.bookSearch) return ' '
          const html = render(tokens, i, options, env, self)
          if (!leanMath) return html
          const tex = md.utils.escapeHtml(tokens[i].content)
          return html.replace(/<span(?: v-pre)? class="katex(?:-display)?"/, tag =>
            tag + ' role="math" data-tex="' + tex + '" aria-label="' + tex + '"')
        }
      }
      md.use(footnote)
      md.use(htmlTableInline)
      md.use(readableTables)
      md.use(alertTitleInline)
      if (settings.readerTitleLinks) md.use(headingLinks, root)
      // Prevent Vue SFC interpolation errors on inline code containing `{{` or `}}` (e.g. Verilog `{4{a}}`, Go/Jinja templates).
      const origCodeInline = md.renderer.rules.code_inline
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        if (tokens[idx].content.includes('{{') || tokens[idx].content.includes('}}')) {
          tokens[idx].attrSet('v-pre', '')
        }
        return origCodeInline
          ? origCodeInline(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options)
      }
    },
  },
  postRender({ teleports }) {
    if (teleports?.['#tk-popover-container']) {
      // Teek's hidden panels use client z-index and visibility state.
      teleports.body = (teleports.body ?? '') + '<div id="tk-popover-container" data-allow-mismatch="children"></div>'
    }
  },
  vite: {
    // Keep Teek's switch, style preferences and touch policy. Only replace
    // the hover calculation at the verified 1.6.3 import, in dev and build.
    optimizeDeps: { exclude: ['vitepress-theme-teek'] },
    plugins: [{
      // VitePress 1.6.4 exposes a loader per locale but its dialog only uses
      // the current one. Leave its keyboard, highlighting and navigation intact.
      name: 'book-local-search',
      enforce: 'pre',
      resolveId(id) {
        if (id === 'virtual:book-search') return fileURLToPath(new URL('./search-tokenizer.ts', import.meta.url))
      },
      transform(code, id) {
        if (!id.replaceAll('\\', '/').endsWith('/vitepress/dist/client/theme-default/components/VPLocalSearchBox.vue')) return
        const load = /MiniSearch\.loadJSON<Result>\(\s*\(await searchIndexData\.value\[localeIndex\.value\]\?\.\(\)\)\?\.default,/
        const query = /results\.value = index\s*\.search\(filterTextValue\)\s*\.slice\(0, 16\)/
        if (!load.test(code) || !query.test(code) || !code.includes('const vitePressData = useData()') ||
            !code.includes("import localSearchIndex from '@localSearchIndex'")) {
          this.warn('Unknown VitePress local search dialog. Using native locale search.')
          return
        }
        return code
          .replace("import localSearchIndex from", "import { createBookSearch } from 'virtual:book-search'\nimport localSearchIndex from")
          .replace(load, "createBookSearch(searchIndexData.value, localeIndex.value, vitePressData.page.value.relativePath === 'index.md', MiniSearch,")
          .replace(query, 'const hits = await index.search(filterTextValue)\n    if (canceled) return\n    results.value = hits.slice(0, 16)')
      },
    }, {
      name: 'book-spotlight',
      enforce: 'pre',
      async resolveId(id, importer) {
        if (id !== './components/spotlight-hover.vue2.mjs' || !importer) return
        const file = importer.split(/[?#]/, 1)[0].replaceAll('\\', '/')
        const entry = 'es/components/theme/theme-enhance/src/spotlight.vue2.mjs'
        if (!file.endsWith('/vitepress-theme-teek/' + entry)) return
        try {
          const pkg = JSON.parse(await readFile(file.slice(0, -entry.length) + 'package.json', 'utf8'))
          if (pkg.name === 'vitepress-theme-teek' && pkg.version === '1.6.3') {
            return fileURLToPath(new URL('./theme/BookSpotlight.vue', import.meta.url))
          }
        } catch {
          // A different package layout should continue using Teek's own component.
        }
      },
    }],
    ssr: { noExternal: ['vitepress-theme-teek'] },
    build: {
      assetsInlineLimit: 0,
      ...(process.env.BOOK_LOW_MEMORY === '1' ? { rollupOptions: { treeshake: false } } : {}),
    },
  },
  themeConfig: {
    teekHome: false,
    articleAnalyze: { enabled: false, showInfo: false, showCreateDate: false, imageViewer: { enabled: false } },
    articleUpdate: { enabled: false },
    breadcrumb: { enabled: false },
    image: { enabled: false },
    // Keep Teek's top-right ThemeEnhance reading panel (layout, max-width, color palette, spotlight) enabled.
    themeEnhance: { enabled: true, themeColor: { disabledInMobile: true } },
    codeBlock: { enabled: true, collapseHeight: 700 },
    anchorScroll: false,
    i18nRouting: false,
    socialLinks: settings.github ? [{ icon: 'github', link: settings.github }] : [],
    search: {
      provider: 'local',
      options: {
        miniSearch: { options: { tokenize: tokenizeBook } },
        locales: (settings.lang ?? 'zh-CN').startsWith('zh') ? { root: zhSearch, zh: zhSearch } : { zh: zhSearch },
        _render(source, env, md) {
          const searchEnv = { ...env, bookSearch: true }
          const html = md.render(source, searchEnv)
          if (searchEnv.frontmatter?.search === false) return ''
          return html
            .replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/g, heading =>
              heading.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/g, (link, attrs, label) =>
                /\bclass="header-anchor"/.test(attrs) ? link : label,
              ),
            )
        },
      },
    },
  },
}

export function readingTheme(sidebar: DefaultTheme.Sidebar, zh: boolean) {
  return {
    sidebar,
    ...(zh ? {
      sidebarMenuLabel: '目录', returnToTopLabel: '回到顶部', langMenuLabel: '切换语言',
      lightModeSwitchTitle: '切换到浅色', darkModeSwitchTitle: '切换到深色',
    } : {}),
    outline: { level: [2, 3] as [number, number], label: zh ? '页面导航' : 'On this page' },
    docFooter: zh ? { prev: '上一页', next: '下一页' } : { prev: 'Previous page', next: 'Next page' },
  }
}
