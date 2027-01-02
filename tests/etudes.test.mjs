import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { casesPhoto } from '../vitrine/etudes.mjs'
import { etudes } from '../vitrine/etudes/serie.mjs'

const dossier = new URL('../vitrine/etudes/', import.meta.url)
const fiches = Object.values(etudes).flat()
const rendu = id => id.replace(/-(\d)$/, '-etude-$1') + '.webp'

// Nombre de vues extérieures puis intérieures de chaque rame.
const vues = { m: [4, 0], reseau: [3, 5], atlantique: [3, 3], duplex: [4, 5], oceane: [6, 4] }

test('inventaire des 37 comparaisons et des 111 fichiers WebP', () => {
  assert.deepEqual(Object.keys(etudes).sort(), Object.keys(vues).sort())
  const fichiers = []
  for (const [rame, [ext, int]] of Object.entries(vues)) {
    const ids = [
      ...Array.from({ length: ext }, (_, i) => rame + '-' + (i + 1)),
      ...Array.from({ length: int }, (_, i) => rame + '-interieur-' + (i + 1)),
    ]
    assert.deepEqual(etudes[rame].map(e => e.id).sort(), ids.sort(), rame)
    for (const id of ids) fichiers.push(id + '.webp', id + '-mini.webp', rendu(id))
  }
  assert.deepEqual(readdirSync(dossier).filter(f => /\.webp$/i.test(f)).sort(), fichiers.sort())
})

test('sources, crédits et licences de chaque ligne de PHOTOGRAPHIES.md', () => {
  const doc = readFileSync(new URL('../forge/PHOTOGRAPHIES.md', import.meta.url), 'utf8')
  assert.ok(doc.includes('](../vitrine/etudes/serie.mjs)'), 'lien vers la série')
  const lignes = doc.split(/\r?\n/).filter(l => l.startsWith('| ['))
  assert.equal(lignes.length, fiches.length)
  const sources = new Set()
  for (const e of fiches) {
    const { id, title, author, source, license, terms } = e
    for (const champ of ['titre', 'note', 'title', 'author', 'source', 'license', 'terms']) {
      assert.ok(typeof e[champ] === 'string' && e[champ].trim(), id + ' · ' + champ)
    }
    assert.match(source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:[^/?#\s]+\.jpg$/i, id)
    const original = decodeURIComponent(new URL(source).pathname)
    assert.ok(!sources.has(original), id + ' · source en double')
    sources.add(original)
    assert.match(license, /^(CC0 1\.0|CC BY(-SA)? [234]\.0)$/, id)
    const chemin = license === 'CC0 1.0' ? 'publicdomain/zero/1.0'
      : 'licenses/' + license.slice(3).toLowerCase().replace(' ', '/')
    assert.equal(terms, 'https://creativecommons.org/' + chemin + '/', id)
    const ligne = '| [' + title.replaceAll('|', '·') + '](' + source + ') | ' + author +
      ' | [' + license + '](' + terms + ') | [Rendu](../vitrine/etudes/' + rendu(id) + ') |'
    assert.ok(lignes.includes(ligne), id + ' · attribution ou lien de rendu incohérent')
  }
})

test('liens de comparaison du README et nombre de photographies créditées', () => {
  const guide = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const licences = readFileSync(new URL('../LICENCES.md', import.meta.url), 'utf8')
  const bord = fiches.filter(e => e.id.includes('-interieur-')).length
  assert.ok(licences.includes(fiches.length + ' photographies de comparaison'))
  assert.ok(guide.includes(fiches.length + ' photographies de référence'))
  assert.ok(guide.includes((fiches.length - bord) + ' prises à l’extérieur et ' + bord + ' à bord'))
  const liens = [...guide.matchAll(/\]\((https:[^()\s]*[?&]etude=[^()\s]*)\)/g)]
  assert.ok(liens.length >= 3)
  for (const [, lien] of liens) {
    const { hash, searchParams } = new URL(lien)
    const rame = searchParams.get('rame')
    assert.equal(hash, '#photos', lien)
    assert.equal(searchParams.has('photo'), false, lien)
    assert.ok(etudes[rame]?.some(e => e.id === searchParams.get('etude')), lien)
  }
})

// La publication produit des WebP simples, avec un unique bloc VP8 et son octet de bourrage éventuel.
function dimensions(nom) {
  const b = readFileSync(new URL(nom, dossier))
  assert.ok(b.length > 1000, nom)
  assert.equal(b.toString('latin1', 0, 4), 'RIFF', nom)
  assert.equal(b.readUInt32LE(4) + 8, b.length, nom)
  assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8 ', nom)
  const taille = b.readUInt32LE(16)
  assert.equal(20 + taille + taille % 2, b.length, nom)
  assert.equal(b.toString('hex', 23, 26), '9d012a', nom)
  const w = b.readUInt16LE(26), h = b.readUInt16LE(28)
  assert.ok(w > 0 && h > 0 && w < 16384 && h < 16384, nom)
  return { w, h, grand: Math.max(w, h) }
}

test('les deux vues occupent la plus grande surface possible sans recadrage', () => {
  for (const { id } of fiches) {
    const { w, h } = dimensions(id + '.webp')
    const ratio = w / h
    for (const [largeur, hauteur] of [[320, 283], [568, 149], [390, 537], [768, 612], [1209, 713], [1680, 644]]) {
      for (const paire of [false, true]) {
        const c = casesPhoto(largeur, hauteur, ratio, paire)
        assert.equal(c.nx * c.ny, paire ? 2 : 1)
        assert.ok(c.largeur > 0 && c.hauteur > 0)
        assert.ok(c.largeur * c.nx + (c.nx - 1) * c.espace <= largeur + 1e-6, id)
        assert.ok(c.hauteur * c.ny + (c.ny - 1) * c.espace <= hauteur + 1e-6, id)
        assert.ok(Math.abs(c.largeur / c.hauteur - ratio) < 1e-6, id)
        const autre = paire
          ? Math.min((largeur - (c.ny - 1) * c.espace) / c.ny, (hauteur - (c.nx - 1) * c.espace) / c.nx * ratio)
          : Math.min(largeur, hauteur * ratio)
        assert.ok(c.largeur + 1e-6 >= autre, id)
      }
    }
  }
})

test('dimensions des photographies, miniatures et rendus, y compris les portraits', () => {
  for (const { id } of fiches) {
    const photo = dimensions(id + '.webp')
    const mini = dimensions(id + '-mini.webp')
    const modele = dimensions(rendu(id))
    assert.ok(photo.grand >= 1280, id + ' · photographie')
    assert.ok([320, 480].includes(mini.w), id + ' · miniature')
    assert.ok(modele.grand >= 3840, id + ' · grand côté du rendu inférieur à 3 840 pixels')
    // Comparer les petits côtés à échelle égale pour tolérer les arrondis de redimensionnement.
    for (const [image, tolerance, type] of [[mini, 1, 'miniature'], [modele, 3, 'rendu']]) {
      const ecart = Math.abs(image.w * photo.h - image.h * photo.w) / photo.grand
      assert.ok(ecart <= tolerance, id + ' · proportions ' + type + ' · écart ' + ecart.toFixed(2) + ' px')
    }
  }
})
