// node --test tests/reflets-baies.test.mjs
// Moteur livré avec la vitrine. Seul le rendu WebGL est simulé.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import * as T from '../vitrine/three/three.module.min.js'

const three = new URL('../vitrine/three/three.module.min.js', import.meta.url)
const lien = registerHooks({
  resolve(id, contexte, suite) {
    if (id === 'three') return { url: three.href, shortCircuit: true }
    return suite(id, contexte)
  },
})
const { coupeMiroir, refletsBaies } = await import('../vitrine/reflets-baies.mjs')
lien.deregister()

function proche(a, b) {
  assert.ok(Math.abs(a - b) < 1e-6, a + ' au lieu de ' + b)
}

test('baie inclinée, symétrie du point de vue et rejet du décor extérieur', () => {
  const centre = new T.Vector3(0, 1.15, 1.39)
  const n = new T.Vector3(0, -.18, -1).normalize()
  const plan = new T.Plane().setFromNormalAndCoplanarPoint(n, centre)
  const oeil = new T.PerspectiveCamera(62, 1.65, .025, 300)
  oeil.position.set(-.5, 1.29, .41)
  oeil.lookAt(centre)
  oeil.setViewOffset(1650, 1000, 120, 0, 1500, 1000)
  oeil.updateMatrixWorld()
  const miroir = new T.PerspectiveCamera()
  assert.ok(coupeMiroir(oeil, plan, miroir))
  const image = miroir.getWorldPosition(new T.Vector3())
  proche(miroir.matrixWorld.determinant(), 1)
  proche(plan.distanceToPoint(image), -plan.distanceToPoint(oeil.position))
  proche(image.clone().lerp(oeil.position, .5).distanceTo(plan.projectPoint(oeil.position, new T.Vector3())), 0)
  // La découpe rejette le fond et le feuillet, mais conserve les détails du store.
  const profondeur = d => centre.clone().addScaledVector(n, d).project(miroir).z
  assert.ok(profondeur(-.08) < -1 && profondeur(0) < -1)
  assert.ok(profondeur(.005) > -1 && profondeur(.005) < 1)
  for (const point of [centre, centre.clone().add(new T.Vector3(.13, .1, -.018))]) {
    const a = point.clone().project(oeil), b = point.clone().project(miroir)
    proche(a.x, -b.x)
    proche(a.y, b.y)
    proche(point.distanceTo(b.unproject(miroir)), 0)
  }
})

function salle() {
  const scene = new T.Scene()
  const oeil = new T.PerspectiveCamera(65, 16 / 9, .03, 80)
  const initial = new T.WebGLRenderTarget(1, 1)
  const rendu = {
    taille: new T.Vector2(3840, 2160),
    cible: initial,
    passes: [],
    extensions: { has: nom => nom === 'EXT_color_buffer_float' },
    getDrawingBufferSize(taille) { return taille.copy(this.taille) },
    getRenderTarget() { return this.cible },
    setRenderTarget(cible) { this.cible = cible },
    render(s, vue) {
      assert.equal(s, scene)
      assert.ok(scene.children.every(o => !o.visible), 'les baies ne se reflètent pas mutuellement')
      this.passes.push({ cible: this.cible, position: vue.getWorldPosition(new T.Vector3()) })
    },
  }
  function baie(nom, x, y, z, largeur = .55) {
    const vitre = new T.Mesh(new T.PlaneGeometry(largeur, .65), new T.MeshStandardMaterial({ name: nom }))
    vitre.position.set(x, y, z)
    scene.add(vitre)
    return vitre
  }
  return { scene, oeil, rendu, initial, baie }
}

test('Bistro M, une seule passe par paroi visible et un plan propre à chaque pont', () => {
  const { scene, baie, oeil, rendu, initial } = salle()
  for (const x of [-.42, .42]) {
    baie('Vitrage · voyageurs intérieur', x, 1.15, 1.41)
    baie('Vitrage · voyageurs intérieur', x, 3.13, 1.29)
  }
  const prises = refletsBaies(scene, true)
  const u = prises.uniformes
  for (const [niveau, y, z] of [[0, 1.15, 1.41], [1, 3.13, 1.29]]) {
    oeil.position.set(0, y, 0)
    oeil.lookAt(0, y, 1)
    prises.tracer(rendu, scene, oeil, false)
    assert.equal(rendu.cible, initial)
    assert.ok(scene.children.every(o => o.visible))
    assert.equal(rendu.passes.length, 1)
    const { cible, position } = rendu.passes.pop()
    proche(position.z, 2 * z)
    assert.equal(u.niveauVitre.value, niveau)
    assert.deepEqual([u.activeA.value, u.activeB.value], [0, 1])
    assert.equal(u.glaceB.value, cible.texture)
    assert.equal(cible.texture.type, T.HalfFloatType)
    assert.equal(cible.width, 1152)
    assert.equal(cible.scissorTest, true)
    const [x0, y0, w, h] = cible.scissor.toArray()
    assert.ok(x0 > 0 && y0 > 0 && x0 + w < cible.width && y0 + h < cible.height)
    // Toute l'ouverture doit être comprise dans le rectangle rendu, avec sa marge.
    for (const vitre of scene.children.filter(v => v.position.y === y)) {
      const points = vitre.geometry.attributes.position
      for (let i = 0; i < points.count; i++) {
        const p = new T.Vector3().fromBufferAttribute(points, i).add(vitre.position).project(oeil)
        const px = (1 - p.x) * cible.width / 2, py = (1 + p.y) * cible.height / 2
        assert.ok(px >= x0 + 8 && px <= x0 + w - 8 && py >= y0 + 8 && py <= y0 + h - 8)
      }
    }
  }
  prises.liberer()
})

test('vue en enfilade, découpe des deux flancs en bord d’écran et libération des textures', () => {
  const { scene, baie, oeil, rendu } = salle()
  for (const z of [-1.4, 1.4]) baie('Vitre de la salle', 0, 1, z, 8)
  oeil.position.set(0, 1, 0)
  oeil.lookAt(1, 1, 0)
  const prises = refletsBaies(scene), u = prises.uniformes
  prises.tracer(rendu, scene, oeil, true)
  assert.equal(u.niveauVitre.value, -1)
  assert.deepEqual([u.activeA.value, u.activeB.value], [1, 1])
  assert.equal(rendu.passes.length, 2)
  const cibles = rendu.passes.map(p => p.cible)
  assert.notEqual(cibles[0], cibles[1])
  for (const cible of cibles) {
    assert.equal(cible.width, 576)
    assert.equal(cible.texture.type, T.UnsignedByteType)
    const [x, y, w, h] = cible.scissor.toArray()
    assert.ok(x === 0 || x + w === cible.width)
    assert.ok(w > 0 && w < cible.width && y >= 0 && h > 0 && y + h <= cible.height)
  }
  rendu.taille.set(900, 600)
  prises.tracer(rendu, scene, oeil, true)
  let libres = 0
  for (const [i, cible] of cibles.entries()) {
    assert.equal(rendu.passes[i + 2].cible, cible)
    assert.ok(cible.width < 576)
    cible.addEventListener('dispose', () => libres++)
  }
  prises.tracer(rendu, scene, new T.OrthographicCamera(), true)
  assert.equal(rendu.passes.length, 4)
  assert.deepEqual([u.activeA.value, u.activeB.value], [0, 0])
  prises.liberer()
  prises.liberer()
  assert.equal(libres, 2)
  assert.deepEqual([u.glaceA.value, u.glaceB.value], [null, null])
})

test('après un échec du rendu, la destination et la visibilité initiales sont rétablies', () => {
  const { scene, baie, oeil, rendu, initial } = salle()
  assert.equal(refletsBaies(scene), null)
  const a = baie('Baie voyageur', 0, 1, -1.32)
  const b = baie('Baie voyageur', 0, 1, 1.32)
  b.visible = false
  oeil.position.set(0, 1, 0)
  const prises = refletsBaies(scene)
  rendu.render = () => { throw new Error('interruption') }
  assert.throws(() => prises.tracer(rendu, scene, oeil, false), /interruption/)
  assert.equal(rendu.cible, initial)
  assert.deepEqual([a.visible, b.visible], [true, false])
  prises.liberer()
})

test('bar, une passe commune aux plans de travail et aucune sous le verre', () => {
  const { scene, baie, oeil, rendu, initial } = salle()
  const nom = 'Verre fumé sur laque prune'
  const tables = [-.67,.67].map(z => baie(nom, 1, 1.061, z, 1.26))
  for (const o of tables) o.rotation.x = -Math.PI / 2
  oeil.position.set(-1.3, 1.52, .03)
  oeil.lookAt(1, .97, .003)
  const r = refletsBaies(scene, false, nom)
  r.tracer(rendu, scene, oeil, false)
  assert.equal(rendu.passes.length, 1)
  assert.equal(rendu.cible, initial)
  assert.equal(rendu.passes[0].cible.texture, r.horizontal.aspectBar.value)
  proche(rendu.passes[0].position.y, 2 * 1.061 - 1.52)
  assert.ok(tables.every(o => o.visible))
  assert.equal(r.horizontal.aspectActif.value, 1)
  oeil.position.y = .96
  r.tracer(rendu, scene, oeil, false)
  assert.equal(rendu.passes.length, 1)
  assert.equal(r.horizontal.aspectActif.value, 0)
  r.liberer()
  assert.equal(r.horizontal.aspectBar.value, null)
})

test('bar, le sol reste visible dans les vitres et la réflexion ne boucle pas', () => {
  const { scene, baie, oeil, rendu } = salle()
  const nom = 'Sol vinyle moucheté'
  const sol = baie(nom, 1.5, 0, 0, 5)
  sol.rotation.x = -Math.PI / 2
  const vitres = [-1.4,1.4].map(z => baie('Vitre de la salle', 1, 1, z, 4))
  oeil.position.set(0, 1.4, 0)
  oeil.lookAt(1, .87, 0)
  const r = refletsBaies(scene, false, nom)
  const phases = []
  rendu.render = () => {
    assert.ok(vitres.every(v => !v.visible))
    phases.push([sol.visible,r.horizontal.aspectActif.value])
  }
  for(const mobile of [false,true]) {
    r.tracer(rendu, scene, oeil, mobile)
    assert.deepEqual(phases.splice(0), [[true,0],[true,0],[false,0]])
    assert.ok(sol.visible && vitres.every(v => v.visible))
  }
  r.liberer()
})

test('Bistro, les deux bornes inclinées partagent leur reflet au seul niveau bas', () => {
  const { scene, oeil, rendu, initial } = salle()
  const plan = new T.Plane(new T.Vector3(0, 1, -.51175), -.734).normalize()
  const points = []
  for (const [x, nom] of [[-.2985, 'Borne Ecran'], [1.0625, 'Visuel_BistroEcrans']]) {
    const p = []
    for (const u of [-.146, .146]) for (const z of [.70662, 1.10277]) {
      p.push(x + u, .734 + .51175 * z, z)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    const dalle = new T.Mesh(geo, new T.MeshStandardMaterial({name: nom}))
    points.push(dalle)
    scene.add(dalle)
  }
  rendu.render = (s, v) => {
    assert.equal(scene, s)
    assert.notEqual(miroir.caisses.aspectBar.value, rendu.cible.texture,
      'une borne ne peut pas échantillonner le tampon dans lequel elle est dessinée')
    rendu.passes.push(v.getWorldPosition(new T.Vector3()))
  }
  const miroir = refletsBaies(scene, true)
  assert.ok(miroir.caisses)
  assert.equal(miroir.horizontal, null)
  let passes = 0
  for (const y of [1.694, 1.694, 3.08, .27, 1.694]) {
    oeil.position.set(.352, y, y < 1 ? 1.261 : -.68)
    oeil.lookAt(.367, 1.18, .907)
    miroir.tracer(rendu, scene, oeil, false)
    assert.equal(rendu.cible, initial)
    if (y === 1.694) passes++
    assert.equal(rendu.passes.length, passes)
    assert.equal(miroir.caisses.aspectActif.value, y === 1.694 ? 1 : 0)
    if (y === 1.694) {
      proche(plan.distanceToPoint(oeil.position), -plan.distanceToPoint(rendu.passes[0]))
      assert.equal(miroir.caisses.aspectBar.value.name, 'Bornes · Bistro')
    }
  }
  miroir.liberer()
  assert.equal(miroir.caisses.aspectBar.value, null)
  for (const o of points) {
    o.geometry.dispose()
    o.material.dispose()
  }
})
