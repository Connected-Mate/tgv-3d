import {dessin} from './icones.mjs'
import {brut} from './chemins.mjs'
import {comparer} from './etudes.mjs'

const lumiere = {jour:'Jour', soir:'Soir', fond:'Studio'}
function chemin(photo, variante = '') {
  const local = variante === '-mini' || photo.cle === 'motrice'
  return (local ? '' : brut) + 'planches/' + photo.file + variante + '.webp'
}
const sujet = (p, portrait=false) => p.cle === 'profil' && p.amb === 'fond'
  ? (portrait ? 'Vue plongeante' : 'La motrice de profil') : p.titre
const numero = i => String(i + 1).padStart(2, '0')
const borner = (n, min, max) => Math.max(min, Math.min(max, n))
const bouton = (action, icone, nom, classe='') =>
  `<button data-photo-action="${action}" class="nu ${classe}" aria-label="${nom}" title="${nom}">${dessin(icone)}</button>`

// Alterner détails, vues d’ensemble et intérieurs avant de retrouver les mêmes angles.
function parcours(images) {
  const ordre = [
    'motrice','bord-premiere','face','bord-conduite','feux','bord-bar',
    'profil','bord-fenetre','livree','bord-carre','baies','bord-seconde',
    'captage','bord-table','bogie','bord-bagages','porte','bord-porte',
    'voitures','bord-comptoir','articulation','bord-cafe','toiture','bord-pause',
    'parebrise','cabine','bord-poste','retour','arriere'
  ]
  const groupes = new Map(ordre.map(cle => [cle, []]))
  for (const image of images) {
    if (!groupes.has(image.cle)) groupes.set(image.cle, [])
    groupes.get(image.cle).push(image)
  }
  const vues = []
  for (let passage = 0; vues.length < images.length; passage++) {
    let index = 0
    for (const groupe of groupes.values()) {
      const depart = groupe.length === 2 ? Math.floor(index / 2) + 1 : index
      if (passage < groupe.length) vues.push(groupe[(depart + passage) % groupe.length])
      index++
    }
  }
  return vues
}

export function phototheque({rames, rame, ouvrir3d, choisir, annoncer}) {
  const page = document.querySelector('#photos')
  const boite = document.querySelector('#tirage')
  const liste = parcours(rame.images)
  const controle = new AbortController()
  const ecouter = (el, type, fn, options) => el.addEventListener(type, fn, {...options, signal:controle.signal})
  let selection = liste, lieu = '', index = 0, lecture = false, minuteur
  let portrait = window.matchMedia('(orientation: portrait)').matches

  page.innerHTML = `
    <div class="ph-entete">
      <div class="ph-titre">
        <p>Photothèque <span aria-hidden="true">·</span> <span class="ph-nombre" role="status"></span></p>
        <div class="ph-choix">
          <h1>${rame.name}</h1>${dessin('bas', 28)}
          <select aria-label="Choisir une rame">${rames.map(r =>
            `<option value="${r.id}"${r.id === rame.id ? ' selected' : ''}>${r.name}</option>`).join('')}</select>
        </div>
      </div>
      <div class="ph-filtres">
        <div role="group" aria-label="Point de vue">
          <button class="filtre" data-lieu="">Tout</button>
          <button class="filtre" data-lieu="extérieur">À quai</button>
          <button class="filtre" data-lieu="à bord">À bord</button>
        </div>
        <div class="ph-choix ph-lumiere">
          <span></span>${dessin('bas',16)}
          <select aria-label="Lumière"><option value="">Toutes les lumières</option>${Object.entries(lumiere).map(
            ([val, lib]) => `<option value="${val}">${lib}</option>`).join('')}</select>
        </div>
      </div>
      <div class="ph-lire">
        <button id="comparer" class="pilule" aria-label="Comparer les photographies aux rendus 3D" aria-haspopup="dialog" title="Comparer les photographies aux rendus 3D">${dessin('comparaison',19)}<span>Comparer</span></button>
        <button class="ph-defiler pilule accent" aria-label="Lancer le diaporama" title="Lancer le diaporama">${dessin('lecture',16)}<span>Diaporama</span></button>
      </div>
    </div>
    <div class="ph-grille"></div>
    <button class="ph-haut">${dessin('retour',18)} Haut de page</button>`

  const grille = page.querySelector('.ph-grille')
  const lum = page.querySelector('.ph-lumiere select')
  const trains = page.querySelector('.ph-titre select')
  const defiler = page.querySelector('.ph-defiler')
  // La grille ne décode que les aperçus voisins. Le plein format attend la loupe.
  const proximite = window.IntersectionObserver && new IntersectionObserver(entrees => {
    for (const {target, isIntersecting} of entrees) {
      if (!grille.contains(target)) continue
      const img = target.querySelector('img')
      if (!isIntersecting) img.removeAttribute('src')
      else if (!img.hasAttribute('src')) img.src = img.dataset.mini
    }
  }, {rootMargin:'500px 0px'})

  function remplir() {
    proximite?.disconnect()
    for (const o of lum.options) {
      o.disabled = !!o.value && !liste.some(p => (!lieu || lieu === p.region) && p.amb === o.value)
    }
    if (lum.selectedOptions[0]?.disabled) lum.value = ''
    page.querySelector('.ph-lumiere span').textContent = lumiere[lum.value] || 'Lumière'
    for (const b of page.querySelectorAll('[data-lieu]')) b.setAttribute('aria-pressed', b.dataset.lieu === lieu)
    selection = liste.filter(p => (!lieu || lieu === p.region) && (!lum.value || lum.value === p.amb))
    page.querySelector('.ph-nombre').textContent = selection.length + ' vues'
    grille.innerHTML = selection.map((p, i) => {
      const mini = chemin(p, '-mini'), original = chemin(p)
      return `<button class="ph-vue" data-index="${i}" aria-haspopup="dialog" aria-label="Agrandir · ${sujet(p)} · ${lumiere[p.amb]}">
        <span class="ph-cadre">
          <img width="1280" height="720" alt="${sujet(p)} · ${rame.name} ${rame.number} · ${lumiere[p.amb]}" decoding="async" loading="${i && !proximite ? 'lazy' : 'eager'}"
            data-mini="${mini}" data-original="${original}" ${i && proximite ? '' : `src="${mini}"`}>
          <i>${dessin('plein',17)}</i>
        </span>
        <span class="ph-texte"><span>${sujet(p)}</span><small>${lumiere[p.amb]}</small></span>
      </button>`
    }).join('')
    if (proximite) for (const cadre of grille.querySelectorAll('.ph-cadre')) proximite.observe(cadre)
  }

  ecouter(trains, 'change', () => choisir(trains.value))
  ecouter(page.querySelector('.ph-filtres'), 'click', e => {
    const b = e.target.closest('[data-lieu]')
    if (b) { lieu = b.dataset.lieu; remplir() }
  })
  ecouter(lum, 'change', remplir)
  ecouter(page.querySelector('.ph-haut'), 'click', () => {
    trains.focus({preventScroll:true})
    window.scrollTo(0, 0)
  })
  ecouter(grille, 'click', e => {
    const b = e.target.closest('[data-index]')
    if (b) ouvrir(+b.dataset.index)
  })
  ecouter(defiler, 'click', () => { ouvrir(0); jouer(true) })
  remplir()

  boite.innerHTML = `
    <div class="ph-barre">
      <div class="ph-legende" aria-live="polite" aria-atomic="true">
        <p class="ph-detail"></p><h2 id="titre-photo"></h2>
      </div>
      <div class="ph-variantes">
        <div role="group" aria-label="Éclairage de cette vue" aria-keyshortcuts="L">
          ${[['jour','soleil'],['soir','lune'],['fond','appareil']].map(([amb,icone]) =>
            `<button data-ambiance="${amb}" title="${lumiere[amb]} · Changer de lumière (L)" aria-label="${lumiere[amb]}">
              ${dessin(icone,17)}<span>${lumiere[amb]}</span>
            </button>`).join('')}
        </div>
      </div>
      <button class="ph-format" data-photo-action="format" aria-label="Cadrage portrait"><i></i><span></span></button>
      <a class="ph-original nu" aria-label="Télécharger l’original" download>${dessin('charge')}</a>
      ${bouton('fermer','retirer','Fermer (Échap)','ph-fermer')}
    </div>
    <div class="ph-ecran">
      <img draggable="false" alt="">
      <p role="status" hidden>Image indisponible</p>
    </div>
    <div class="ph-pied">
      <div class="ph-parcours">
        ${bouton('avant','precedent','Vue précédente (←)')}
        <span class="ph-index"></span>
        ${bouton('apres','suivant','Vue suivante (→)')}
        <button class="nu" data-photo-action="defiler"></button>
      </div>
      <div class="ph-zoom">
        ${bouton('moins','moins','Réduire (−)')}
        <button data-photo-action="reset" title="Rétablir le cadrage (0)" aria-label="Rétablir le cadrage"></button>
        ${bouton('plus','plus','Agrandir (+)')}
      </div>
      <button class="ph-modele" data-photo-action="modele">${dessin('vue',18)}<span>Voir en 3D</span></button>
    </div>`

  const lire = sel => boite.querySelector(sel)
  const ecran = lire('.ph-ecran'), photo = lire('img'), lien = lire('a')
  // Un lien interorigine ignore download. Ne charger le blob qu’au clic.
  ecouter(lien, 'click', async e => {
    if (lien.origin === location.origin || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    const {href, download} = lien
    try {
      const rep = await fetch(href, {signal:controle.signal, credentials:'omit'})
      if (!rep.ok) throw new Error()
      const a = document.createElement('a')
      a.download = download
      a.href = URL.createObjectURL(await rep.blob())
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 20000)
    } catch {
      if (!controle.signal.aborted) annoncer('Téléchargement impossible. Enregistrez directement l’image affichée.')
    }
  })
  const format = lire('.ph-format'), play = lire('[data-photo-action="defiler"]')
  const variantes = lire('.ph-variantes')
  const ambiances = [...variantes.querySelectorAll('button')]
  const points = new Map()
  let nouvelleGrille = false
  let z = 1, x = 0, y = 0, debut, doubleTap

  function adresse(p) {
    const url = new URL(location.href)
    if (p) {
      url.searchParams.set('rame', rame.id)
      url.searchParams.set('photo', p.file)
    } else url.searchParams.delete('photo')
    if (url.href !== location.href) history.replaceState(history.state, '', url.href)
  }

  function jouer(actif) {
    clearTimeout(minuteur)
    lecture = actif
    play.innerHTML = dessin(actif ? 'pause' : 'lecture', 17)
    play.title = actif ? 'Mettre en pause' : 'Lancer le diaporama'
    play.setAttribute('aria-label', play.title)
    lire('.ph-legende').setAttribute('aria-live', actif ? 'off' : 'polite')
    if (actif) minuteur = setTimeout(() => { afficher(index + 1); jouer(true) }, 5000)
  }

  function cadrer() {
    const w = ecran.clientWidth, h = ecran.clientHeight
    const ratio = portrait ? 4/5 : 16/9
    const dx = Math.max(0, (Math.min(w,h * ratio) * z - w) / 2)
    const dy = Math.max(0, (Math.min(h,w / ratio) * z - h) / 2)
    x = borner(x, -dx, dx)
    y = borner(y, -dy, dy)
    photo.style.transform = `translate(${x}px,${y}px) scale(${z})`
    ecran.classList.toggle('ph-agrandi', z > 1)
    lire('[data-photo-action="reset"]').textContent = Math.round(z * 100) + ' %'
    lire('[data-photo-action="moins"]').disabled = z === 1
    lire('[data-photo-action="plus"]').disabled = z === 6
  }

  function zoom(valeur, pivotX = 0, pivotY = 0, dx = 0, dy = 0) {
    if (lecture) jouer(false)
    const cible = borner(valeur, 1, 6)
    x = pivotX + (x - pivotX) * cible / z + dx
    y = pivotY + (y - pivotY) * cible / z + dy
    z = cible
    cadrer()
  }

  function eclairer(ambiance) {
    const avant = selection[index]
    const cible = liste.find(p => p.cle === avant.cle && p.region === avant.region && p.amb === ambiance)
    if (!cible || cible === avant) return
    if (lecture) jouer(false)
    // Garder le secteur de la visite et, s'il y en a un, déplacer le filtre de lumière.
    if (lum.value) {
      lum.value = ambiance
      remplir()
      nouvelleGrille = true
    }
    // La prise de profil en studio utilise une autre caméra.
    const memeVue = avant.cle !== 'profil' || ![avant.amb, ambiance].includes('fond')
    afficher(selection.indexOf(cible), memeVue)
  }

  function afficher(n, garderCadre = false) {
    points.clear()
    doubleTap = debut = null
    index = (n + selection.length) % selection.length
    const p = selection[index]
    const detail = `${rame.name} · ${p.region === 'extérieur' ? 'À quai' : 'À bord'} · ${lumiere[p.amb]}`
    for (const b of ambiances) {
      b.hidden = !liste.some(q => q.cle === p.cle && q.region === p.region && q.amb === b.dataset.ambiance)
      b.setAttribute('aria-pressed', b.dataset.ambiance === p.amb)
    }
    variantes.hidden = ambiances.filter(b => !b.hidden).length < 2
    lire('#titre-photo').textContent = sujet(p, portrait)
    lire('.ph-detail').textContent = detail
    lire('.ph-index').textContent = numero(index) + ' / ' + selection.length
    format.setAttribute('aria-pressed', portrait)
    format.title = portrait ? 'Passer au format paysage' : 'Passer au format portrait'
    lire('.ph-format span').textContent = portrait ? 'Portrait' : 'Paysage'
    lien.href = chemin(p, portrait ? '-tel' : '')
    lien.download = p.file + (portrait ? '-portrait' : '') + '.webp'
    lien.title = 'Télécharger l’original'
    lire('.ph-ecran p').hidden = true
    photo.alt = sujet(p, portrait) + ' · ' + detail
    photo.src = lien.href
    if (!garderCadre) {
      x = y = 0
      z = 1
    }
    cadrer()
    adresse(p)
  }

  function ouvrir(n) {
    jouer(false)
    afficher(n)
    boite.showModal()
    lire('.ph-fermer').focus({preventScroll:true})
  }

  function fermer() {
    jouer(false)
    points.clear()
    photo.removeAttribute('src')
    adresse(null)
    if (boite.open) boite.close()
    if (nouvelleGrille) {
      nouvelleGrille = false
      grille.querySelector(`[data-index="${index}"]`)?.focus()
    }
  }

  ecouter(photo, 'load', () => {
    lien.title = `Télécharger l’original · ${photo.naturalWidth} × ${photo.naturalHeight} px`
    cadrer()
  })
  ecouter(photo, 'error', () => {
    if (boite.open && photo.hasAttribute('src')) {
      photo.removeAttribute('src')
      lire('.ph-ecran p').hidden = false
      jouer(false)
    }
  })
  ecouter(boite, 'cancel', e => { e.preventDefault(); fermer() })
  ecouter(boite, 'close', () => { if (!boite.open && photo.hasAttribute('src')) fermer() })
  ecouter(window, 'resize', () => { if (boite.open) cadrer() })
  ecouter(document, 'visibilitychange', () => { if (document.hidden && lecture) jouer(false) })
  ecouter(boite, 'click', e => {
    const variante = e.target.closest('[data-ambiance]')
    if (variante) return eclairer(variante.dataset.ambiance)
    const action = e.target.closest('[data-photo-action]')?.dataset.photoAction
    if (!action) return
    if (action === 'defiler') return jouer(!lecture)
    if (lecture) jouer(false)
    if (action === 'fermer') fermer()
    if (action === 'modele') { fermer(); ouvrir3d(selection[index]) }
    if (action === 'avant') afficher(index - 1)
    if (action === 'apres') afficher(index + 1)
    if (action === 'format') { portrait = !portrait; afficher(index) }
    if (action === 'reset') zoom(1)
    if (action === 'plus') zoom(z * 1.5)
    if (action === 'moins') zoom(z / 1.5)
  })
  ecouter(boite, 'keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key.toLowerCase() === 'l' && !variantes.hidden) {
      e.preventDefault()
      e.stopPropagation()
      const boutons = ambiances.filter(b => !b.hidden)
      const actif = boutons.findIndex(b => b.getAttribute('aria-pressed') === 'true')
      const cible = boutons[(actif+1) % boutons.length]
      eclairer(cible.dataset.ambiance)
      if (variantes.contains(document.activeElement)) cible.focus({preventScroll:true})
      return
    }
    if (z > 1 && e.shiftKey && e.key.startsWith('Arrow')) {
      e.preventDefault()
      e.stopPropagation()
      zoom(z, 0, 0, 65 * ((e.key === 'ArrowLeft') - (e.key === 'ArrowRight')),
                    65 * ((e.key === 'ArrowUp') - (e.key === 'ArrowDown')))
      return
    }
    const action = {ArrowLeft:'avant', ArrowRight:'apres', '+':'plus', '=':'plus', '-':'moins', '0':'reset'}[e.key]
    if (!action) return
    e.preventDefault()
    e.stopPropagation()
    lire(`[data-photo-action="${action}"]`).click()
  })

  function point(e) {
    const rect = ecran.getBoundingClientRect()
    return {x:e.clientX - rect.left - rect.width / 2, y:e.clientY - rect.top - rect.height / 2}
  }
  const distance = (a,b) => Math.hypot(a.x - b.x, a.y - b.y)

  ecouter(ecran, 'wheel', e => {
    e.preventDefault()
    const p = point(e)
    const delta = e.deltaY * (e.deltaMode ? 16 : 1)
    zoom(z * Math.exp(-delta * (e.ctrlKey ? 0.012 : 0.003)), p.x, p.y)
  }, {passive:false})
  ecouter(ecran, 'pointerdown', e => {
    if (e.button !== 0 || points.size >= 2) return
    if (lecture) jouer(false)
    ecran.setPointerCapture(e.pointerId)
    const p = point(e)
    points.set(e.pointerId, p)
    debut = points.size === 1 ? p : null
    if (!debut) doubleTap = null
  })
  ecouter(ecran, 'pointermove', e => {
    const ancien = points.get(e.pointerId)
    if (!ancien) return
    const p = point(e)
    const dx = p.x - ancien.x, dy = p.y - ancien.y
    points.set(e.pointerId, p)
    if (points.size === 2) {
      const autre = [...points.values()].find(q => q !== p)
      const rapport = distance(p, autre) / Math.max(1, distance(ancien, autre))
      zoom(z * rapport, (ancien.x + autre.x) / 2, (ancien.y + autre.y) / 2, dx / 2, dy / 2)
    } else if (z > 1) zoom(z, 0, 0, dx, dy)
  })
  ecouter(ecran, 'pointerup', e => {
    if (!points.delete(e.pointerId) || !debut || points.size) return
    const p = point(e)
    const dx = p.x - debut.x, dy = p.y - debut.y
    if (z === 1 && Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.3)) {
      afficher(index + (dx > 0 ? -1 : 1))
    } else if (distance(p, debut) < 8) {
      if (e.pointerType === 'mouse' || (doubleTap && e.timeStamp - doubleTap.t < 350 && distance(p, doubleTap) < 32)) {
        zoom(z === 1 ? 2 : 1, p.x, p.y)
        doubleTap = null
      } else doubleTap = {...p, t:e.timeStamp}
    }
    debut = null
  })
  ecouter(ecran, 'lostpointercapture', e => {
    if (points.delete(e.pointerId)) debut = doubleTap = null
  })

  const ranger = comparer(rame, page, ecouter, annoncer)
  const cible = new URL(location.href).searchParams.get('photo')
  if (cible !== null) {
    const i = selection.findIndex(p => p.file === cible)
    if (i >= 0) ouvrir(i)
    else { adresse(null); annoncer('Cette vue est introuvable.') }
  }

  return () => {
    controle.abort()
    ranger()
    clearTimeout(minuteur)
    proximite?.disconnect()
    points.clear()
    if (boite.open) boite.close()
    boite.replaceChildren()
    page.replaceChildren()
  }
}
