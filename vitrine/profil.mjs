import {brut} from './chemins.mjs'
import {dessin} from './icones.mjs'
import {profil} from './silhouettes.mjs'

const borner = (x, a, b) => Math.min(b, Math.max(a, x))
const maximum = 4

// Cadrages orthographiques du modèle, en mètres. L'origine verticale est le dessus du rail.
export function planche(rame, raccord) {
  return raccord ? {debut:-2.29, largeur:50, haut:5.7195, hauteur:6.819}
                 : {debut:-2, largeur:rame.length+4, haut:6.04, hauteur:6.8}
}

// w,h = fenêtre en pixels CSS, W,H = source originale. Conserver un même point
// sous le curseur ou sous le milieu des deux doigts, puis limiter aux bords.
export function cadrer(v, zoom, x=v.w/2, y=v.h/2, dx=0, dy=0) {
  const min = Math.min(v.w/v.W, v.h/v.H)
  const z = borner(zoom, min, maximum)
  const placer = (espace, pivot, origine, deplacement) => espace >= 0 ? espace/2 :
    borner(pivot + deplacement - (pivot-origine)*z/v.z, espace, 0)
  return {...v, min, z, x:placer(v.w-v.W*z,x,v.x,dx), y:placer(v.h-v.H*z,y,v.y,dy)}
}

export function cible(v, rame, n) {
  const {power, length, caisses} = rame
  const p = planche(rame, v.raccord)
  const centre = v.raccord ? power : caisses[n-1]?.center ?? (n ? length-power/2 : power/2)
  const largeur = v.raccord ? 14 : (caisses[n-1]?.length ?? power)+3
  const z = Math.min(v.w*p.largeur/largeur/v.W, v.h*.94/v.H)
  return cadrer({...v,z:1,x:v.w/2-v.W*(centre-p.debut)/p.largeur,y:(v.h-v.H)/2}, z)
}

export function observerProfil(rames, rame, position = 0) {
  if (document.querySelector('dialog[open]')) return
  const boite = document.createElement('dialog')
  boite.id = 'profil'
  boite.setAttribute('aria-label','Profil orthographique des rames')
  const bouton = (action, icone, nom) =>
    `<button class="nu" data-profil="${action}" title="${nom}" aria-label="${nom}">${dessin(icone)}</button>`
  boite.innerHTML = `
    <div class="pr-entete">
      <div class="pr-titre">
        <p>Profil orthographique</p>
        <label><span></span>${dessin('bas',18)}
          <select aria-label="Choisir la rame à examiner">${rames.map(r=>
            `<option value="${r.id}">${r.name} · ${r.number}</option>`).join('')}</select>
        </label>
      </div>
      <div class="pr-pas">${bouton('avant','precedent','Véhicule précédent (←)')}
        <strong role="status"></strong>${bouton('apres','suivant','Véhicule suivant (→)')}</div>
      <a class="nu" download aria-label="Télécharger la planche originale">${dessin('charge')}</a>
      ${bouton('fermer','retirer','Fermer (Échap)')}
    </div>
    <div class="pr-table">
      <p role="status"></p>
      <div class="pr-trait" role="slider" tabindex="0" aria-label="Hauteur sur la maquette, au-dessus du rail"
        aria-orientation="vertical" aria-valuemin="0" aria-valuemax="5.7" hidden><span></span></div>
    </div>
    <div class="pr-choix">
      <div class="pr-vues">
        <button data-profil="tout" title="Afficher la rame entière (0)">Rame entière</button>
        <button data-profil="raccord" title="Raccord entre la motrice de tête et la voiture 1 (R)">Raccord</button>
        <button data-profil="trait" aria-pressed="false" title="Repère de hauteur mobile sur la maquette (H)">Repère</button>
      </div>
      <div class="pr-zoom">
        ${bouton('moins','moins','Éloigner (−)')}<span></span>${bouton('plus','plus','Rapprocher (+)')}
        <button data-profil="natif" title="Taille originale (1)" aria-label="Taille originale (1)">1:1</button>
      </div>
    </div>
    <div class="pr-plan"><div></div></div>
    <p class="pr-aide">Glisser pour déplacer · Molette ou + / − pour zoomer · ← / → pour changer de véhicule · H pour afficher le repère · ↑ / ↓ pour régler sa hauteur</p>`
  const $ = s=>boite.querySelector(s)
  const action = nom=>$('[data-profil="'+nom+'"]')
  const table = $('.pr-table'), trait = $('.pr-trait'), etat = $('.pr-table p')
  const choix = $('select'), plan = $('.pr-plan div'), lien = $('a')
  // Hauteur de la coiffe au droit du raccord, mesurée depuis le rail.
  const sommet = r => r.decks===1 ? 4.11 : r.id==='duplex' ? 4.30 : 4.32
  let vue, image, mode, repere = sommet(rame), dernierTap
  const doigts = new Map()
  const echelle = () => vue.H*vue.z/planche(rame,vue.raccord).hauteur
  const hauteurY = y => planche(rame,vue.raccord).haut-(y-vue.y)/echelle()
  function graduer() {
    if (trait.hidden || !vue) return
    const y = vue.y+(planche(rame,vue.raccord).haut-repere)*echelle()
    const valeur = repere.toFixed(2)
    trait.style.top = y+'px'
    trait.firstElementChild.textContent = '≈ '+valeur.replace('.',',')+' m'
    trait.setAttribute('aria-valuenow',valeur)
    trait.setAttribute('aria-valuetext',trait.textContent+' au-dessus du rail sur la maquette')
  }
  function afficher(v, cadrage = 'libre') {
    vue = v
    mode = cadrage
    const {w,x,y,W,z,min,raccord} = v
    // Le navigateur affiche directement la planche, sans toile intermédiaire ni réencodage.
    image.style.width = W*z+'px'
    image.style.transform = `translate(${x}px,${y}px)`
    $('.pr-zoom span').textContent = Math.round(z*100)+' %'
    action('moins').disabled = z<=min
    action('plus').disabled = z>=maximum
    const tout = !raccord && z<=min && cadrage!=='detail'
    action('tout').setAttribute('aria-pressed',String(tout))
    action('raccord').setAttribute('aria-pressed',String(raccord))
    const p = planche(rame,raccord)
    const debut = p.debut-x*p.largeur/(W*z), largeur = w*p.largeur/(W*z)
    const centre = debut+largeur/2
    // En paysage très bas, le cadre peut contenir plusieurs véhicules.
    const n = tout ? -1 : raccord ? 0 : cadrage==='detail' ? position :
      centre<rame.power ? 0 : rame.caisses.find(c=>centre<c.x+c.length)?.n ?? rame.cars+1
    const pct = m=>borner(m/rame.length*100,0,100)+'%'
    plan.style.setProperty('--debut',pct(debut))
    plan.style.setProperty('--fin',pct(rame.length-debut-largeur))
    plan.classList.toggle('pr-detail',!tout)
    if (n!==position || plan.dataset.mode!==String(raccord)) {
      position=n
      plan.dataset.mode=String(raccord)
      $('.pr-pas strong').textContent = tout ? 'Rame entière' : raccord ? 'Raccord M1 · 01' :
        !n ? 'Motrice de tête' : n>rame.cars ? 'Motrice de queue' : 'Voiture '+String(n).padStart(2,'0')
      for (const el of plan.querySelectorAll('[data-position]'))
        el.setAttribute('aria-pressed',String(!raccord && +el.dataset.position===n))
    }
    graduer()
  }
  function ajuster(cadrage) {
    if (!vue) return
    const v = {...vue,w:table.clientWidth,h:table.clientHeight}
    if (cadrage==='tout' || (cadrage==='libre' && vue.z===vue.min)) afficher(cadrer(v,0),'tout')
    else if (cadrage==='detail') afficher(cible(v,rame,position),'detail')
    else afficher(cadrer(v,vue.z,vue.w/2,vue.h/2,(v.w-vue.w)/2,(v.h-vue.h)/2))
  }
  function charger(raccord, cadrage) {
    doigts.clear()
    vue = null
    image?.remove()
    image = new Image()
    image.alt = rame.name+' · '+(raccord?'Raccord de tête':'Profil orthographique')
    image.draggable = false
    etat.textContent = 'Chargement du profil…'
    table.classList.add('pr-attente')
    delete plan.dataset.mode
    plan.classList.remove('pr-detail')
    $('.pr-zoom span').textContent = '—'
    $('.pr-pas strong').textContent = ''
    image.onload = e=>{
      if (e.target!==image || !boite.open) return
      table.classList.remove('pr-attente')
      etat.textContent = ''
      vue = {W:image.naturalWidth,H:image.naturalHeight,z:1,x:0,y:0,raccord}
      ajuster(cadrage)
    }
    image.onerror = e=>{
      if (e.target===image) etat.textContent = 'Planche indisponible. Choisissez une autre vue.'
    }
    table.prepend(image)
    const chemin='planches/'+rame.id+(raccord?'-raccord.png':'-longueur.webp')
    if(!raccord&&brut){
      lien.href=brut+chemin
      lien.target='_blank'
      lien.rel='noopener'
    }else{
      lien.href=new URL('../'+chemin,import.meta.url)
      lien.removeAttribute('target')
    }
    lien.title = 'Télécharger la planche · '+(raccord?'PNG':'WebP')
    image.src = lien.href
  }
  function selection(r, raccord=false) {
    if (position===rame.cars+1) position=r.cars+1
    else position=Math.min(position,r.cars)
    if(Math.abs(repere-sommet(rame))<.00001)repere=sommet(r)
    rame=r
    choix.value=r.id
    $('.pr-titre span').textContent=r.name+' · '+r.number
    plan.innerHTML=profil(r)
    charger(raccord,position<0&&!raccord?'tout':'detail')
  }
  function aller(n, focus=false) {
    const total = rame.cars+2
    position = (n+total)%total
    delete plan.dataset.mode
    if (!vue || vue.raccord) charger(false,'detail')
    else ajuster('detail')
    if (focus) plan.querySelector('[data-position="'+position+'"]').focus({preventScroll:true})
  }
  function commande(k) {
    if (k==='fermer') return boite.close()
    if (k==='raccord') return vue?.raccord ? ajuster('detail') : charger(true,'detail')
    if (k==='tout') return !vue || vue.raccord ? charger(false,'tout') : ajuster('tout')
    if (k==='avant' || k==='apres') return aller(position<0 ? (k==='avant'?-1:0) : position+(k==='avant'?-1:1),plan.contains(document.activeElement))
    if (!vue) return
    if (k==='trait') {
      trait.hidden = !trait.hidden
      action(k).setAttribute('aria-pressed',String(!trait.hidden))
      if (!trait.hidden) {
        repere=borner(repere,Math.max(0,hauteurY(vue.h-20)),Math.min(5.7,hauteurY(20)))
        graduer()
        trait.focus({preventScroll:true})
      }
    } else afficher(cadrer(vue,k==='natif'?1:vue.z*(k==='plus'?1.5:1/1.5)))
  }
  choix.onchange = ()=>selection(rames.find(r=>r.id===choix.value),vue?.raccord)
  boite.onclick = e=>{
    const voiture=e.target.closest('[data-position]')
    const b=e.target.closest('[data-profil]')
    if (voiture) aller(+voiture.dataset.position)
    if (b) commande(b.dataset.profil)
  }
  boite.onkeydown = e=>{
    if (e.altKey || e.ctrlKey || e.metaKey || e.target===choix) return
    const k=e.key.toLowerCase(), voiture=e.target.closest('[data-position]')
    const touches={'0':'tout','1':'natif','+':'plus','=':'plus','-':'moins',h:'trait',r:'raccord',
      arrowleft:'avant',arrowright:'apres'}
    if (voiture && ['enter',' '].includes(k)) aller(+voiture.dataset.position,true)
    else if (e.target===trait && vue && ['arrowup','arrowdown','home','end'].includes(k)) {
      repere=borner(k==='home'?0:k==='end'?5.7:repere+(e.shiftKey ? .1 : .01)*(k==='arrowup'?1:-1),0,5.7)
      const y=vue.y+(planche(rame,vue.raccord).haut-repere)*echelle()
      afficher(cadrer(vue,vue.z,0,0,0,borner(y,22,vue.h-22)-y))
    } else if (vue && (e.shiftKey || k==='arrowup' || k==='arrowdown') && k.startsWith('arrow')) {
      afficher(cadrer(vue,vue.z,0,0,80*((k==='arrowleft')-(k==='arrowright')),60*((k==='arrowup')-(k==='arrowdown'))))
    } else if (k==='home'||k==='end') aller(k==='home'?0:rame.cars+1,!!voiture)
    else if (Object.hasOwn(touches,k)) commande(touches[k])
    else return
    e.preventDefault()
  }

  function point(e) {
    const rect=table.getBoundingClientRect()
    return {x:e.clientX-rect.left,y:e.clientY-rect.top}
  }
  table.addEventListener('wheel',e=>{
    if (!vue) return
    e.preventDefault()
    const {x,y}=point(e)
    const facteur=[1,16,vue.w][e.deltaMode]||1
    if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY)))
      afficher(cadrer(vue,vue.z,x,y,-facteur*(e.deltaX || e.deltaY)))
    else afficher(cadrer(vue,vue.z*Math.exp(-facteur*e.deltaY*(e.ctrlKey ? .012 : .003)),x,y))
  },{passive:false})
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  function geste() {
    const [a,b]=doigts.values()
    return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(distance(a,b),1)} : {...a,d:1}
  }
  let debut, reglage
  table.onpointerdown = e=>{
    if (!vue || e.button!==0 || doigts.size===2) return
    table.setPointerCapture(e.pointerId)
    const p=point(e)
    doigts.set(e.pointerId,p)
    reglage=doigts.size===1 && trait.contains(e.target) ? hauteurY(p.y)-repere : null
    debut=doigts.size===1 && reglage===null ? p : null
    if (!debut) dernierTap=null
  }
  table.onpointermove = e=>{
    if (!doigts.has(e.pointerId)) return
    const avant=geste(), p=point(e)
    doigts.set(e.pointerId,p)
    if (reglage!==null) {
      repere=borner(hauteurY(p.y)-reglage,0,5.7)
      graduer()
      return
    }
    if (debut && distance(p,debut)>5) debut=dernierTap=null
    if (debut && distance(p,debut)<.5) return
    const apres=geste()
    afficher(cadrer(vue,vue.z*apres.d/avant.d,avant.x,avant.y,apres.x-avant.x,apres.y-avant.y))
  }
  table.onpointerup = e=>{
    if (!doigts.delete(e.pointerId) || !debut) return
    const p=point(e)
    if (dernierTap && e.timeStamp-dernierTap.t<330 && distance(p,dernierTap)<32) {
      afficher(cadrer(vue,vue.z<1?1:vue.z<2?2:vue.min,p.x,p.y))
      dernierTap=null
    } else dernierTap={...p,t:e.timeStamp}
    debut=null
  }
  table.onlostpointercapture = e=>{if (doigts.delete(e.pointerId)) debut=dernierTap=null}
  const taille = new ResizeObserver(()=>ajuster(mode))
  const quitter = ()=>boite.close()
  boite.onclose = ()=>{
    window.removeEventListener('popstate',quitter)
    taille.disconnect()
    boite.remove()
  }
  document.body.append(boite)
  action('fermer').autofocus=true
  boite.showModal()
  window.addEventListener('popstate',quitter)
  taille.observe(table)
  selection(rame)
}
