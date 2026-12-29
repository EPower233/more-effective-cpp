// Reserve the box before fonts and lazy images arrive. A zero-height SVG
// above a translated heading otherwise moves the landing by whole screens.
import { openSync, readSync, closeSync, realpathSync, statSync } from 'node:fs'
import { resolve, relative, isAbsolute, dirname, sep } from 'node:path'

function dimension(value) {
  const m = /^(\d+(?:\.\d+)?)(px|pt|in|cm|mm)?$/i.exec((value || '').trim())
  if (!m) return 0
  const scale = {px:1,pt:96/72,in:96,cm:96/2.54,mm:96/25.4}
  return Number(m[1]) * scale[(m[2] || 'px').toLowerCase()]
}
function dimensions(data) {
  if (data.length < 24) return
  if (data.readUInt32BE(0) === 0x89504e47 && data.toString('ascii',12,16) === 'IHDR')
    return [data.readUInt32BE(16), data.readUInt32BE(20)]
  if (data.toString('ascii',0,3) === 'GIF') return [data.readUInt16LE(6), data.readUInt16LE(8)]
  if (data.toString('ascii',8,12) === 'WEBP' && data.length >= 30) {
    const header = data.toString('ascii',12,16)
    if (header === 'VP8X') return [data.readUIntLE(24,3)+1, data.readUIntLE(27,3)+1]
    if (header === 'VP8L') return [(data.readUInt32LE(21)&0x3fff)+1, ((data.readUInt32LE(21)>>>14)&0x3fff)+1]
    if (header === 'VP8 ') return [data.readUInt16LE(26)&0x3fff,data.readUInt16LE(28)&0x3fff]
  }
  if (data.readUInt16BE(0) === 0xffd8) {
    let p=2
    while (p+9<data.length && data[p]===0xff) {
      if (data[p+1]===0xff) {p++;continue}
      const tag=data[p+1], length=data.readUInt16BE(p+2)
      if (length<2 || tag===0xda || tag===0xd9) break
      if (tag>=0xc0 && tag<=0xcf && ![0xc4,0xc8,0xcc].includes(tag))
        return [data.readUInt16BE(p+7),data.readUInt16BE(p+5)]
      p+=length+2
    }
    return
  }
  const svg = /<svg(?:\s[^>]*?)?>/i.exec(data.toString('utf8').replace(/<!--[\s\S]*?-->/g,''))
  if (!svg) return
  const prop = key => new RegExp('\\s'+key+'\\s*=\\s*([\\x22\\x27])([^\\x22\\x27]+)\\1','i').exec(svg[0])?.[2]
  let w=dimension(prop('width')), h=dimension(prop('height'))
  if (!w || !h) {
    const box=prop('viewBox')?.trim().split(/[\s,]+/).map(Number)
    if (!box || box.length!==4 || !(box[2]>0 && box[3]>0)) return
    if (w) h=w*box[3]/box[2]
    else if (h) w=h*box[2]/box[3]
    else return [box[2],box[3],true]
  }
  return [w,h]
}

export function reservePictures(md, root, base='/') {
  const source = resolve(root,'public')
  const cache = new Map()
  function info(src, env) {
    if (!src || src.startsWith('//')) return
    try {
      const key = decodeURIComponent(src.split(/[?#]/, 1)[0])
      if (!key || /[:\\\0]/.test(key) || key.startsWith('//')) return
      let location
      if (key.startsWith('/')) {
        const clean = base !== '/' && key.startsWith(base) ? key.slice(base.length) : key.slice(1)
        if (clean.split('/').some(v => !v || v.startsWith('.'))) return
        location = resolve(source, clean)
      } else {
        // VitePress may hash a public/ SVG referenced relatively from a
        // translated chapter. Resolve against that chapter, never cwd.
        const page = env?.relativePath || env?.path
        if (typeof page !== 'string' || !page.endsWith('.md')) return
        const doc = resolve(root, page)
        const relDoc = relative(root, doc)
        if (isAbsolute(relDoc) || relDoc.split(sep).some(x => x.startsWith('.'))) return
        location = resolve(dirname(doc), key)
      }
      // Check both the requested path and the symlink target.
      const outside = path => {
        const rel = relative(source, path)
        return isAbsolute(rel) || rel.split(sep).some(x => !x || x.startsWith('.'))
      }
      if (outside(location)) return
      const file = realpathSync(location)
      if (outside(file)) return
      const stat = statSync(file)
      if (!stat.isFile()) return
      const {mtimeMs,size} = stat
      const old=cache.get(file)
      if (old && mtimeMs===old.mtimeMs && size===old.size) return old.box
      const fd=openSync(file,'r')
      let box
      try {
        const data=Buffer.alloc(Math.min(131072,size))
        box=dimensions(data.subarray(0,readSync(fd,data,0,data.length,0)))
      } finally { closeSync(fd) }
      cache.set(file,{mtimeMs,size,box})
      return box
    } catch { return } // The normal broken-link check still owns absent files.
  }
  const image = md.renderer.rules.image
  md.renderer.rules.image=(tokens,i,options,env,self)=>{
    const token=tokens[i]
    if (!env?.bookSearch && !token.attrGet('width') && !token.attrGet('height') &&
       !/\b(?:inline-glyph|inline-diagram|tree-glyph)\b/.test(token.attrGet('class') || '')) {
      const [w,h,fluid] = info(token.attrGet('src'), env) || []
      if (w>0 && h>0 && w<100000 && h<100000) {
        if (!fluid) {
          token.attrSet('width',String(Math.max(1,Math.round(w))))
          token.attrSet('height',String(Math.max(1,Math.round(h))))
        } else if (!/aspect-ratio/i.test(token.attrGet('style') || '')) {
          const style=token.attrGet('style')
          token.attrSet('style',(style ? style+';' : '')+'aspect-ratio:auto '+w+' / '+h)
        }
      }
    }
    return image ? image(tokens,i,options,env,self) : self.renderToken(tokens,i,options)
  }
}
