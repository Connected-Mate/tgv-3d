import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'

test('vitrine locale, types de médias et lecture partielle', { timeout: 15000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'vitrine-'))
  const site = join(temp, 'site')
  let child, closed
  t.after(async () => {
    child?.kill()
    await closed
    await rm(temp, { recursive: true, force: true })
  })
  const files = {
    'index.html': 'text/html', 'README.md': 'text/markdown', 'sitemap.xml':'application/xml',
    'rames/index.html':'text/html', 'rames/tgv-m/index.html':'text/html',
    'histoire/index.html':'text/html', 'histoire/patrick/index.html':'text/html',
    'historique/argent.glb':'model/gltf-binary', 'historique/photos/patrick/avant.webp':'image/webp',
    'vitrine/lib/module.mjs': 'text/javascript', 'vitrine/police.woff2': 'font/woff2',
    'vitrine/ciel.hdr': 'image/vnd.radiance', 'glb/Étage 1.glb': 'model/gltf-binary',
    'usdz/train.usdz': 'model/vnd.usdz+zip', 'blender/train.blend': 'application/octet-stream',
    'planches/train.webp': 'image/webp', 'films/train.mp4': 'video/mp4',
  }
  for (const name of [...Object.keys(files), 'glb/.cache', '../externe.glb']) {
    await mkdir(join(site, name, '..'), { recursive: true })
    await writeFile(join(site, name), '0123456789')
  }
  await symlink('../../externe.glb', join(site, 'glb/lien.glb'))
  await copyFile(new URL('../servir.mjs', import.meta.url), join(site, 'servir.mjs'))
  child = spawn(process.execPath, ['site/servir.mjs'], {
    cwd: temp, env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'],
  })
  closed = once(child, 'close')
  const [base] = await Promise.race([once(createInterface({ input: child.stdout }), 'line'), closed])
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/$/)
  const get = (name, init) => fetch(new URL(name, base), init)
  assert.equal(await (await get('/')).text(), '0123456789')
  for (const [file, type] of Object.entries(files)) {
    const res = await get(file + '?v=1', { method: 'HEAD' })
    assert.equal(res.status, 200, file)
    assert.equal(res.headers.get('content-type').split(';')[0], type)
    assert.equal(res.headers.get('content-length'), '10')
    assert.equal(await res.text(), '')
  }
  const media = 'films/train.mp4'
  for (const [range, content] of [['2-4', '234'], ['8-', '89'], ['-4', '6789']]) {
    const res = await get(media, { headers: { Range: 'bytes=' + range } })
    assert.equal(res.status, 206)
    assert.equal(await res.text(), content)
    if (range === '2-4') assert.equal(res.headers.get('content-range'), 'bytes 2-4/10')
    const tag = res.headers.get('etag')
    assert.ok(tag)
    assert.equal((await get(media, { headers: { 'If-None-Match': tag } })).status, 304)
  }
  for (const chemin of ['rames/', 'rames/tgv-m/', 'rames/tgv-m/?src=test', 'histoire/', 'histoire/patrick/']) {
    assert.equal((await get(chemin)).status, 200, chemin)
  }
  assert.equal((await get(media, { headers: { Range: 'bytes=10-' } })).status, 416)
  assert.equal((await get('/', { method: 'POST' })).status, 405)
  for (const path of ['servir.mjs', 'glb/.cache', 'glb/lien.glb', 'glb/', 'glb/absent.glb']) {
    assert.equal((await get(path)).status, 404, path)
  }
})
