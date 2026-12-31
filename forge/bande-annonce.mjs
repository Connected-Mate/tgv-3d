// TGV 3D · Du studio aux Alpes. Boucle muette de 15 secondes.
// Depuis la racine du dépôt, voir node forge/bande-annonce.mjs --help.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {link, lstat, mkdtemp, rm} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {dirname, extname, join, resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {pipeline} from 'node:stream/promises'
import {fileURLToPath} from 'node:url'

const aide = `node forge/bande-annonce.mjs vertical|paysage <nouveau.mp4> [--apercu]

Produit 450 images à 30 i/s, en H.264 sans son, sans écraser de fichier.
Le dossier de destination doit exister.
  vertical   1080 × 1920
  paysage    1920 × 1080
  --apercu   Divise les dimensions par deux et réduit le temps de rendu.

Prévoir Node.js 20 ou plus, Playwright, Chrome stable avec WebGL 2
et ffmpeg avec libx264 dans le PATH. Le studio est servi sur 127.0.0.1.
PLAYWRIGHT_PATH peut désigner le dossier du module playwright.
CHROME_PATH peut désigner l’exécutable de Chrome.`

const cadence = 30
const longueur = 450
const obturateur = .48

function options(args) {
  const [format, nom, mode] = args
  if (!['vertical', 'paysage'].includes(format) || !nom || extname(nom).toLowerCase() !== '.mp4'
      || args.length > 3 || (mode !== undefined && mode !== '--apercu')) {
    throw new Error(aide)
  }
  const vertical = format === 'vertical'
  const dimensions = base => vertical
    ? {width: 9 * base, height: 16 * base}
    : {width: 16 * base, height: 9 * base}
  const qualite = mode === '--apercu'
    ? {base: 60, echelle: 1, trames: 2, png: false, preset: 'fast', crf: 18}
    : {base: 120, echelle: 1.6666666666666667, trames: 8, png: true, preset: 'slow', crf: 14}
  return {sortie: resolve(nom), vertical, viewport: dimensions(60), ...dimensions(qualite.base), ...qualite}
}

// Une pose donne l’azimut en degrés, le rayon, la cible X et Y, la hauteur
// de la caméra, la largeur du champ et, éventuellement, la cible Z.
function glisser(a, b, u) {
  return a.map((p, i) => p + (b[i] - p) * u)
}

// Courbe de Bézier cubique pour chaque composante de la pose.
function mouvement(a, b, c, d, u) {
  const milieu = glisser(b, c, u)
  return glisser(glisser(glisser(a, b, u), milieu, u), glisser(milieu, glisser(c, d, u), u), u)
}

function decoupage(f, vertical) {
  // Le plan du trio chevauche les deux extrémités de la boucle.
  if (f < 42 || f >= 407) {
    const u = ((f + 43) % longueur) / 85
    const pose = vertical
      ? mouvement(
        [-3.4, 8.36, -1.46, 1.64, 4.14, 7.09],
        [-2.63, 7.77, -1.41, 1.69, 3.43, 6.83],
        [2.62, 7.47, -1.6, 1.77, 2.4, 6.52],
        [3.51, 7.34, -1.61, 1.81, 1.96, 6.34], u)
      : mouvement(
        [-9.7, 20.2, -1.12, 1.74, 5.34, 17.92],
        [-7.5, 19.1, -.77, 1.81, 4.11, 17.29],
        [6.3, 17.1, -.6, 1.81, 1.83, 16.47],
        [12.1, 16.5, -.83, 1.7, 1.39, 15.98], u)
    const plateau = vertical ? [-2.65, 3.59, 3.84] : [-1.79, 1.5, 5.04]
    return {rame: 'trio', decor: 'studio', plateau, pose}
  }
  if (f < 185) {
    const u = (f - 42) / 143
    const pose = vertical
      ? mouvement(
        [44, 8.27, 1.32, 2.1, 2.3, 3.18],
        [26, 8.9, 1.59, 1.89, 3.42, 4.93],
        [17, 10.7, 2.57, 1.79, 2.69, 5.28],
        [46, 12.41, 2.05, 1.93, 1.18, 6.04], u)
      : mouvement(
        [46, 8.85, 2.54, 1.76, 1.81, 7.91],
        [27, 11.38, 4.21, 1.91, 3.57, 11.71],
        [19, 15.41, 5.48, 1.86, 3.41, 14.4],
        [45, 17.93, 5.35, 1.82, 1.35, 16.61], u)
    return {rame: 'm', decor: f < 88 ? 'studio' : f < 136 ? 'foret' : 'alpes', pose}
  }
  if (f < 203) {
    const u = (f - 185) / 18
    const pose = vertical
      ? glisser([74, 8.1, 9.66, 2.08, 1.36, 4.12, 1.35], [92, 7.59, 10.01, 2.25, 1.82, 4.12, 1.35], u)
      : glisser([74, 6.84, 9.39, 2.24, 1.67, 6.24, 1.4], [92, 6.34, 9.92, 2.28, 2.3, 6.01, 1.4], u)
    return {rame: 'm', decor: 'alpes', pose}
  }
  if (f < 305) {
    const u = (f - 203) / 102
    const pose = vertical
      ? mouvement(
        [52, 11.2, 2.77, 1.99, 1.21, 6.83],
        [39, 11.64, 2.49, 1.92, 1.65, 5.76],
        [24, 12.48, 2.64, 1.86, 2.1, 5.13],
        [13, 13.63, 2.88, 1.92, 1.98, 5.4], u)
      : mouvement(
        [45, 12.74, 3.83, 1.93, 1.1, 12.43],
        [38, 14.15, 4.6, 1.97, 1.17, 13.15],
        [27, 16.36, 5.73, 1.86, 1.88, 14.6],
        [19, 19.4, 7.03, 1.83, 1.78, 16.25], u)
    return {rame: 'duplex', decor: f < 248 ? 'alpes' : 'foret', pose}
  }
  const u = (f - 305) / 102
  const pose = vertical
    ? mouvement(
      [13, 13.63, 2.88, 1.92, 1.98, 5.4],
      [2, 14.8, 3.12, 1.96, 1.86, 5.67],
      [-23, 13.7, 2.08, 1.79, 1.32, 5.52],
      [-51, 13.31, 2.41, 1.88, 1.1, 7.24], u)
    : mouvement(
      [19, 19.4, 7.03, 1.83, 1.78, 16.25],
      [9, 20.45, 8.27, 1.8, 1.69, 16.97],
      [-18, 16.71, 5.83, 1.73, 1.61, 15.6],
      [-42, 14.35, 4.56, 1.77, 1.17, 13.97], u)
  return {rame: 'atlantique', decor: f < 337 ? 'foret' : f < 375 ? 'alpes' : 'studio', pose}
}

function prises(i, {trames, vertical}) {
  return Array.from({length: trames}, (_, j) => {
    const f = i + .5 + ((j + .5) / trames - .5) * obturateur
    const plan = decoupage(f / cadence * cadence, vertical)
    // Fondu sur neuf images, uniquement aux changements de décor.
    const bord = [88, 136, 248, 337, 375].find(b => Math.abs(f - b) < 4.5)
    if (bord) {
      const autre = decoupage(bord + (f < bord ? .1 : -.1), vertical)
      const t = .5 - Math.abs(f - bord) / 9
      plan.raccord = {decor: autre.decor, force: t * t * (3 - 2 * t)}
    }
    return plan
  })
}

// Ces deux fonctions s’exécutent dans Chrome. Charger les rames et les
// décors à la taille de départ avant d’agrandir la fenêtre et le tampon WebGL.
async function preparerStudio() {
  const {scene, masquer} = window.regie
  scene.fixe = true
  scene.orbite.enabled = false
  masquer(true)
  await Promise.all(['foret', 'alpes'].map(decor => scene.preparer('m', decor)))
}

async function creerCamera({width, height, echelle, png}) {
  const {Vector3} = await import('three')
  const s = window.regie.scene
  const ligne = s.milieu.commun.children.filter(n => n.isGroup).at(-1)
  const initial = ligne.children.map(o => o.position.x)
  const eclairages = s.plateau.lumiere.children
  const intensites = eclairages.map(o => o.intensity)
  let famille

  s.taille()
  s.observateur.disconnect()
  s.rendu.setDrawingBufferSize(width, height, echelle)
  if (s.canvas.width !== width * echelle || s.canvas.height !== height * echelle) {
    throw new Error('Dimensions du tampon WebGL incorrectes.')
  }

  function toile(options) {
    const toile = document.createElement('canvas')
    toile.width = s.canvas.width
    toile.height = s.canvas.height
    const contexte = toile.getContext('2d', {alpha: false, ...options})
    if (!contexte) throw new Error('Création de la toile de composition impossible.')
    return contexte
  }
  const moyenne = toile({colorType: 'float16'})
  const pont = toile()

  function installer({rame, decor, plateau}) {
    if (famille !== rame) {
      famille = rame
      const decalage = rame === 'duplex' || rame === 'atlantique' ? 9.42 : 6.84
      ligne.children.forEach((o, j) => { o.position.x = initial[j] + decalage })
      eclairages[3].intensity = rame === 'atlantique' ? 1.26 : intensites[3]
      eclairages[0].intensity = rame === 'atlantique' ? .51 : intensites[0]
    }
    if (s.modele !== rame || s.decor !== decor) s.installer(rame, decor)
    if (rame === 'trio') {
      const [a, d, z] = plateau
      const places = [[d, -z, 1], [a, 0, 1], [d, z, 1]]
      for (const [j, id] of ['duplex', 'm', 'atlantique'].entries()) {
        const groupe = s.rames.get(id).groupe
        groupe.position.set(places[j][0], 0, places[j][1])
        groupe.updateMatrixWorld()
      }
      s.plateau.uniforms.quais.value.forEach((v, j) => v.fromArray(places[j]))
    }
  }

  function cadrer({pose, rame, plateau}, [a, b]) {
    const {camera} = s
    const rapport = camera.aspect
    const [az, rayon, vx, vy, y, largeur, vz = 0] = pose
    const angle = az * Math.PI / 180
    const oeil = [vx - rayon * Math.cos(angle), y, vz + rayon * Math.sin(angle)]
    const vise = [vx, vy, vz]
    const fov = 360 / Math.PI * Math.atan(largeur / (2 * Math.hypot(rayon, y - vy) * rapport))
    s.cadrer({oeil, vise, fov})

    // Décaler la lentille en gardant fixe le plan de mise au point.
    const trio = rame === 'trio'
    const flanc = vx > 8.7
    const point = trio ? new Vector3(plateau[0] + 1.55, 2, 0)
      : flanc ? new Vector3(9.8, 2.22, 1.43) : new Vector3(1.81, 1.89, Math.tanh(az * .115) * .43)
    const distance = Math.max(2, -camera.worldToLocal(point).z)
    const ouverture = trio ? .011 : flanc ? .00735 : rapport > 1 ? .020 : .0136
    const dx = ouverture * a, dy = ouverture * b
    camera.translateX(dx)
    camera.translateY(dy)
    const proj = camera.projectionMatrix.elements
    proj[8] -= proj[0] * dx / distance
    proj[9] -= proj[5] * dy / distance
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
  }

  function tracer(plan, lentille, isoler = false) {
    installer(plan)
    cadrer(plan, lentille)
    s.tracer()
    if (!isoler) return
    const studio = plan.decor === 'studio'
    const masques = studio ? [s.plateau.accessoires]
      : [s.milieu.lieux.get(plan.decor).monde, ...s.milieu.commun.children.filter(o => o.isGroup)]
    try {
      for (const objet of masques) objet.visible = false
      s.glace.tracer({
        rendu: s.rendu, scene: s.scene, detourer: true, feux: s.feux, voisins: s.voisins,
        vue: {camera: s.camera, centre: s.orbite.target, entier: false, salle: false},
        options: {soir: studio, voie: true},
      })
    } finally {
      for (const objet of masques) objet.visible = true
    }
  }

  return plans => {
    const n = plans.length
    for (const [j, plan] of plans.entries()) {
      if (s.perte) throw new Error('Contexte WebGL perdu.')
      const k = n === 8 ? [4, 0, 3, 7, 5, 1, 6, 2][j] : j
      const angle = (k + .22) * 2.39996323
      const r = Math.sqrt((k + .48) / n)
      const lentille = [r * Math.cos(angle), r * Math.sin(angle)]
      tracer(plan, lentille)
      moyenne.globalAlpha = 1 / (j + 1)
      if (plan.raccord) {
        pont.globalAlpha = 1
        pont.drawImage(s.canvas, 0, 0)
        tracer({...plan, decor: plan.raccord.decor}, lentille, true)
        pont.globalAlpha = plan.raccord.force
        pont.drawImage(s.canvas, 0, 0)
        moyenne.drawImage(pont.canvas, 0, 0)
      } else {
        moyenne.drawImage(s.canvas, 0, 0)
      }
    }
    const donnees = moyenne.canvas.toDataURL(png ? 'image/png' : 'image/jpeg', .996)
    if (donnees === 'data:,') throw new Error('Image vide.')
    return donnees.split(',')[1]
  }
}

function argumentsFFmpeg({width, height, png, preset, crf}, film) {
  const filtre = `scale=${width}:${height}:flags=lanczos+accurate_rnd:in_range=full:out_range=tv:out_color_matrix=bt709,`
    + 'format=yuv420p,setsar=1,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
  return [
    '-hide_banner', '-v', 'error', '-xerror', '-n', '-filter_threads', '3', '-threads', '3',
    '-f', 'image2pipe', '-framerate', String(cadence), '-vcodec', png ? 'png' : 'mjpeg', '-i', 'pipe:0',
    '-vf', filtre, '-an', '-c:v', 'libx264', '-threads', '4', '-preset', preset, '-crf', String(crf),
    '-g', '60', '-profile:v', 'high', '-color_range', 'tv', '-colorspace', 'bt709',
    '-color_trc', 'bt709', '-color_primaries', 'bt709', '-video_track_timescale', '30000',
    '-movflags', '+faststart', '-map_metadata', '-1', '-metadata', 'title=TGV 3D · Du studio aux Alpes', film,
  ]
}

async function* images(camera, reglages, verifier) {
  for (let i = 0; i < longueur; i++) {
    verifier()
    const plans = prises(i, reglages)
    const b64 = await camera.evaluate((rendre, plans) => rendre(plans), plans)
    verifier()
    yield Buffer.from(b64, 'base64')
    if ((i + 1) % cadence === 0) console.log(`${i + 1}/${longueur} · ${plans[0].rame} · ${plans[0].decor}`)
  }
}

async function encoder(source, reglages, film, signal) {
  const ffmpeg = spawn('ffmpeg', argumentsFFmpeg(reglages, film), {stdio: ['pipe', 'ignore', 'inherit']})
  const fin = once(ffmpeg, 'close').then(([code, interruption]) => {
    if (code !== 0) throw new Error(`Échec de FFmpeg (${interruption ?? code}).`)
  })
  try {
    await Promise.all([fin, pipeline(source, ffmpeg.stdin, {signal})])
  } finally {
    if (ffmpeg.exitCode === null && ffmpeg.signalCode === null) ffmpeg.kill()
    await fin.catch(() => {})
  }
}

async function tourner(chromium, adresse, reglages, film, signal) {
  const {viewport, width, height, echelle, png, trames} = reglages
  const {CHROME_PATH} = process.env
  const navigateur = await chromium.launch({
    ...(CHROME_PATH ? {executablePath: resolve(CHROME_PATH)} : {channel: 'chrome'}),
    args: ['--disable-background-networking', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
  })
  const interrompre = () => { navigateur.close().catch(() => {}) }
  signal.addEventListener('abort', interrompre)
  try {
    signal.throwIfAborted()
    const page = await navigateur.newPage({viewport, deviceScaleFactor: 1, serviceWorkers: 'block'})
    page.setDefaultTimeout(75000)
    let erreur
    const verifier = () => {
      signal.throwIfAborted()
      if (erreur) throw erreur
    }
    page.on('pageerror', e => { erreur ??= e })
    page.on('console', message => {
      if (['warning', 'error'].includes(message.type()) && /Shader Error|Invalid|GL_INVALID|ERROR:/.test(message.text())) {
        erreur ??= new Error(message.text().slice(0, 500))
      }
    })
    page.on('response', r => {
      if (r.status() >= 400) erreur ??= new Error(`HTTP ${r.status()} · ${r.url()}`)
    })
    await page.context().route('**/*', route =>
      route.request().url().startsWith(adresse) ? route.continue() : route.abort())
    await page.goto(adresse + '?regie#studio', {waitUntil: 'domcontentloaded'})
    await page.waitForFunction(() => window.regie || document.querySelector('.st-panne'))
    verifier()
    if (await page.locator('.st-panne').count()) throw new Error('Studio indisponible. Vérifier WebGL 2.')
    await page.evaluate(preparerStudio)
    await page.setViewportSize({width, height})
    const camera = await page.evaluateHandle(creerCamera, {width, height, echelle, png})
    console.log(`${width} × ${height} · ${trames} prises par image`)
    await encoder(images(camera, reglages, verifier), reglages, film, signal)
    verifier()
  } finally {
    signal.removeEventListener('abort', interrompre)
    await navigateur.close()
  }
}

async function avecServeur(chromium, reglages, film, signal) {
  const script = fileURLToPath(new URL('../servir.mjs', import.meta.url))
  const serveur = spawn(process.execPath, [script], {
    env: {...process.env, PORT: '0'}, stdio: ['ignore', 'pipe', 'inherit'],
  })
  const fin = once(serveur, 'close')
  try {
    // servir.mjs annonce le port retenu par listen() une fois le serveur prêt.
    const lignes = createInterface({input: serveur.stdout})
    const [adresse] = await Promise.race([once(lignes, 'line', {signal}), fin])
    if (!/^http:\/\/127\.0\.0\.1:[1-9]\d*\/$/.test(adresse)) throw new Error('Serveur local indisponible.')
    await tourner(chromium, adresse, reglages, film, signal)
  } finally {
    serveur.kill()
    await fin
  }
}

async function fabriquer(reglages) {
  const {sortie} = reglages
  const existe = await lstat(sortie).catch(e => {
    if (e.code !== 'ENOENT') throw e
  })
  if (existe) throw new Error(`Fichier déjà présent · ${sortie}`)
  const {PLAYWRIGHT_PATH} = process.env
  const {chromium} = createRequire(import.meta.url)(PLAYWRIGHT_PATH ? resolve(PLAYWRIGHT_PATH) : 'playwright')
  const arret = new AbortController()
  const interrompre = () => arret.abort(new Error('Tournage interrompu.'))
  const signaux = ['SIGINT', 'SIGTERM', 'SIGHUP']
  const dossier = await mkdtemp(join(dirname(sortie), '.tgv-'))
  const film = join(dossier, 'film.mp4')
  for (const nom of signaux) process.on(nom, interrompre)
  try {
    await avecServeur(chromium, reglages, film, arret.signal)
    arret.signal.throwIfAborted()
    // Le lien publie le film complet sans jamais remplacer une sortie
    // créée par un autre processus pendant le calcul.
    await link(film, sortie)
    console.log(`Film terminé · ${sortie}`)
  } catch (e) {
    throw arret.signal.reason ?? e
  } finally {
    await rm(dossier, {recursive: true, force: true})
    for (const nom of signaux) process.off(nom, interrompre)
  }
}

const args = process.argv.slice(2)
try {
  if (args.length === 1 && args[0] === '--help') console.log(aide)
  else await fabriquer(options(args))
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
}
