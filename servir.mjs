// Exécuter avec « node servir.mjs ». PORT=0 laisse le système choisir le port.
import { createReadStream, realpathSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { isAbsolute, join, relative, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const root = realpathSync(fileURLToPath(new URL('.', import.meta.url)))
const folders = new Set(['vitrine', 'glb', 'usdz', 'blender', 'planches', 'films', 'rames', 'historique', 'histoire'])
const mime = {
  html: 'text/html; charset=utf-8', xml: 'application/xml; charset=utf-8', md: 'text/markdown; charset=utf-8',
  css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', usdz: 'model/vnd.usdz+zip',
  blend: 'application/octet-stream', hdr: 'image/vnd.radiance', ktx2: 'image/ktx2',
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon', gif: 'image/gif',
  woff: 'font/woff', woff2: 'font/woff2', mp4: 'video/mp4', webm: 'video/webm',
  wasm: 'application/wasm', pdf: 'application/pdf', zip: 'application/zip',
}

function allowed(parts) {
  if (parts.length === 1) return ['index.html', 'README.md', 'sitemap.xml'].includes(parts[0])
  return folders.has(parts[0]) && parts.every(p => p && !p.startsWith('.') && !/[\\\0]/.test(p))
}

async function resolveFile(url) {
  const path = decodeURIComponent(url.split('?')[0])
  if (!path.startsWith('/')) return
  const entree = path === '/' || ((path.startsWith('/rames/') || path.startsWith('/histoire/')) && path.endsWith('/'))
  const parts = (entree ? path + 'index.html' : path).slice(1).split('/')
  if (!allowed(parts)) return
  // Vérifier aussi la destination réelle des liens symboliques.
  const file = await realpath(join(root, ...parts))
  const target = relative(root, file)
  if (!isAbsolute(target) && allowed(target.split(sep))) return file
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header)
  if (!match || !(match[1] || match[2])) return
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[2] && match[1] ? Math.min(Number(match[2]), size - 1) : size - 1
  return { start, end }
}

async function serve(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  const file = await resolveFile(req.url)
  const info = file && await stat(file)
  if (!info?.isFile()) return res.writeHead(404).end()

  const { size, mtimeMs } = info
  const etag = `W/"${size}-${mtimeMs}"`
  res.setHeader('ETag', etag)
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Accept-Ranges', 'bytes')
  const tags = req.headers['if-none-match']?.split(',') ?? []
  if (tags.some(t => t.trim() === '*' || t.trim().replace(/^W\//, '') === etag.slice(2))) {
    return res.writeHead(304).end()
  }

  const range = req.method === 'GET' && !req.headers['if-range']
    ? byteRange(req.headers.range, size) : undefined
  if (range && range.start > range.end) {
    return res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
  }
  if (range) res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
  const ext = file.split('.').pop().toLowerCase()
  res.writeHead(range ? 206 : 200, {
    'Content-Type': Object.hasOwn(mime, ext) ? mime[ext] : 'application/octet-stream',
    'Content-Length': range ? range.end - range.start + 1 : size,
    'X-Content-Type-Options': 'nosniff',
  })
  if (req.method === 'HEAD') return res.end()
  await pipeline(createReadStream(file, range), res)
}

const port = process.env.PORT ?? '8000'
if (!/^\d+$/.test(port) || Number(port) > 65535) throw new Error('PORT doit être entre 0 et 65535.')
const server = createServer((req, res) => {
  serve(req, res).catch(err => {
    if (res.headersSent) return res.destroy()
    const missing = err instanceof URIError || ['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP'].includes(err.code)
    res.writeHead(missing ? 404 : 500).end()
  })
})
server.listen(Number(port), '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${server.address().port}/`)
})
