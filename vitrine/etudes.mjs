import {dessin} from './icones.mjs'
import {etudes} from './etudes/serie.mjs'

const nomImage = id => 'vitrine/etudes/'+id+'.webp'
const rendu = id => nomImage(id.replace(/-(\d)$/,'-etude-$1'))
const limite = (x,a,b) => Math.max(a,Math.min(x,b))
const outil = (action,icone,nom) =>
  `<button type="button" class="nu" data-etude="${action}" title="${nom}" aria-label="${nom}">${dessin(icone)}</button>`

// Les deux images ont le même cadrage. Conserver la disposition qui
// maximise la surface visible de chacune, même après rotation du téléphone.
export function casesPhoto(l,h,ratio,paire) {
  const espace=paire?Math.min(8,Math.floor(Math.min(l,h)/8)):0
  const empiler=paire && Math.min(l,(h-espace)*ratio/2)>Math.min((l-espace)/2,h*ratio)
  const nx=paire&&!empiler?2:1, ny=empiler?2:1
  const maxL=(l-(nx-1)*espace)/nx, maxH=(h-(ny-1)*espace)/ny
  const largeur=Math.min(maxL,maxH*ratio)
  return {largeur,hauteur:largeur/ratio,maxL,maxH,nx,ny,espace}
}

// Dans la visite, le comparateur est temporaire. On conserve la caméra, le
// numéro de voiture, l’ambiance et le lien de la vue interactive au retour.
export function comparerSurPlace(rame,cle,annoncer,sortir){
  if(!etudes[rame.id]?.some(p=>p.id===cle)){
    annoncer('Cette comparaison est indisponible.')
    return
  }
  const ecoute=new AbortController()
  const ecouter=(cible,nom,fn,options)=>cible.addEventListener(nom,fn,{...options,signal:ecoute.signal})
  const detruire=comparer(rame,document.body,ecouter,annoncer,cle)
  const boite=document.getElementById('etude')
  function liberer(){
    if(ecoute.signal.aborted)return
    ecoute.abort()
    detruire()
    boite.remove()
    sortir()
  }
  ecouter(boite,'close',liberer)
  return liberer
}

export function comparer(rame, page, ecouter, annoncer, cleInitiale='') {
  const serie = etudes[rame.id]
  const bouton = page.querySelector('#comparer')
  const boite = document.createElement('dialog')
  boite.id = 'etude'
  boite.setAttribute('aria-labelledby','ep-titre')
  boite.innerHTML = `
    <header>
      <div class="ep-entete" aria-live="polite">
        <p>${rame.name}  ·  Comparaison <span></span></p>
        <h2 id="ep-titre"></h2>
      </div>
      <div class="ep-outils">
        <button type="button" class="ep-paire" data-etude="paire" aria-pressed="false" aria-keyshortcuts="D"
                title="Afficher les deux images séparément (D)" aria-label="Deux vues séparées">
          ${dessin('paire',18)}<span>Deux vues</span>
        </button>
        <div class="ep-zoom">
          ${outil('moins','moins','Réduire (−)')}
          <button data-etude="reset" title="Rétablir le cadrage (0)" aria-label="Rétablir le cadrage">100 %</button>
          ${outil('plus','plus','Agrandir (+)')}
        </div>
      </div>
      <a class="ep-rendu nu" download aria-label="Télécharger le rendu 3D" title="Télécharger le rendu 3D">${dessin('charge')}</a>
      ${outil('fermer','retirer','Fermer (Échap)')}
    </header>
    <div class="ep-scene">
      <div class="ep-duo" hidden>
        <div class="ep-calque"><img class="ep-modele" draggable="false" alt=""></div>
        <div class="ep-portion"><img class="ep-reel" draggable="false" alt=""></div>
        <button class="ep-cote ep-gauche" data-etude="photo">Photo</button>
        <button class="ep-cote ep-droite" data-etude="maquette">3D</button>
        <div class="ep-seuil" tabindex="0" role="slider" aria-label="Part de la photographie" aria-orientation="horizontal"
             aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
          <span>${dessin('precedent',15)}${dessin('suivant',15)}</span>
        </div>
      </div>
      <p class="ep-attente" role="status"></p>
    </div>
    <div class="ep-mention">
      <p class="ep-note"></p>
      <p class="ep-credit">Photographie de <a class="ep-source" target="_blank" rel="noopener noreferrer"></a> ·
        <a class="ep-droits" target="_blank" rel="noopener noreferrer"></a> · Format WebP</p>
    </div>
    <div class="ep-bande">
      ${outil('avant','precedent','Étude précédente (←)')}
      <div class="ep-pellicule" role="group" aria-label="Études de cette rame">
        ${serie.map(({id,titre})=>`<button data-cliche="${id}" aria-label="${titre}" title="${titre}">
          <img alt="" draggable="false" data-src="${nomImage(id+'-mini')}"></button>`).join('')}
      </div>
      ${outil('apres','suivant','Étude suivante (→)')}
    </div>`
  page.append(boite)
  const q = selecteur => boite.querySelector(selecteur)
  const controle = nom => q(`[data-etude="${nom}"]`)
  const ecran = q('.ep-scene'), cadre = q('.ep-duo'), seuil = q('.ep-seuil')
  const photo=q('.ep-portion'), modele=q('.ep-calque')
  let paire=false, cases, ancrage=null
  const boutons = [...boite.querySelectorAll('[data-cliche]')]
  const bande = q('.ep-pellicule'), attente = q('.ep-attente')
  const doigts = new Map()
  let index = 0, partage = 50, largeur = 0, hauteur = 0
  let zoom = 1, x = 0, y = 0, ratio = 0, geste = '', edition = 0, rappel
  let origine, dernier, toucher, message

  function adresse(cle) {
    if(cleInitiale)return
    const url = new URL(location.href)
    if (cle) {
      url.searchParams.set('rame',rame.id)
      url.searchParams.set('etude',cle)
      url.searchParams.delete('photo')
    } else url.searchParams.delete('etude')
    if (url.href !== location.href) history.replaceState(history.state,'',url.href)
  }

  function separer(n) {
    partage = limite(Math.round(n),0,100)
    cadre.style.setProperty('--limite',partage+'%')
    seuil.setAttribute('aria-valuenow',partage)
    seuil.setAttribute('aria-valuetext',`Photo ${partage} %, rendu 3D ${100-partage} %`)
    controle('photo').setAttribute('aria-pressed',!paire && partage===100)
    controle('maquette').setAttribute('aria-pressed',!paire && partage===0)
  }

  function placer(z=zoom, px=0, py=0, dx=0, dy=0) {
    const taille = limite(z,1,6)
    // Une photo de paysage peut remplir la hauteur du téléphone en zoomant.
    if (!cases) return
    const {maxL,maxH,nx,ny,espace}=cases
    const l = Math.min(maxL,largeur*taille)
    const h = Math.min(maxH,hauteur*taille)
    const mx = (largeur*taille-l)/2, my = (hauteur*taille-h)/2
    cadre.style.width=(l*nx+espace*(nx-1))+'px'
    cadre.style.height=(h*ny+espace*(ny-1))+'px'
    cadre.style.setProperty('--case-l',l+'px')
    cadre.style.setProperty('--case-h',h+'px')
    x = limite(px+(x-px)*taille/zoom+dx,-mx,mx)
    y = limite(py+(y-py)*taille/zoom+dy,-my,my)
    zoom = taille
    cadre.style.setProperty('--loupe',`translate(${x}px, ${y}px) scale(${zoom})`)
    cadre.classList.toggle('ep-agrandi',zoom>1)
    controle('reset').textContent = Math.round(100*zoom)+' %'
    controle('moins').disabled = zoom===1
    controle('plus').disabled = zoom===6
  }

  function cadrer() {
    if (!boite.open || !ratio) return
    cases=casesPhoto(ecran.clientWidth,ecran.clientHeight,ratio,paire)
    const {largeur:l,hauteur:h}=cases
    if (!l || !h) return
    if (largeur && hauteur) { x*=l/largeur; y*=h/hauteur }
    largeur=l
    hauteur=h
    cadre.style.setProperty('--base-l',l+'px')
    cadre.style.setProperty('--base-h',h+'px')
    placer()
  }
  function disposer(deux) {
    gestesFinis()
    paire=deux
    controle('paire').setAttribute('aria-pressed',paire)
    controle('paire').title=paire?'Retrouver le curseur (D)':'Afficher les deux images séparément (D)'
    cadre.classList.toggle('ep-separe',paire)
    seuil.hidden=paire
    separer(partage)
    cadrer()
  }
  const taille = new ResizeObserver(cadrer)
  taille.observe(ecran)

  function presenter(p) {
    q('.ep-entete span').textContent = `${index+1} / ${serie.length}`
    q('#ep-titre').textContent = p.titre
    q('.ep-note').textContent = p.note
    const auteur = q('.ep-source'), droits = q('.ep-droits')
    auteur.textContent=p.author
    auteur.href=p.source
    auteur.title=p.title+' · Original sur Wikimedia Commons'
    droits.textContent=p.license
    droits.href=p.terms
    const lien = q('.ep-rendu')
    lien.href = rendu(p.id)
    lien.download = p.id+'-3d.webp'
  }

  function choisir(i) {
    const vue = ++edition
    index = (i+serie.length)%serie.length
    const p = serie[index]
    gestesFinis()
    clearTimeout(rappel)
    clearTimeout(message)
    boutons.forEach((b,j)=>b.setAttribute('aria-pressed',j===index))
    const b = boutons[index]
    bande.scrollLeft = b.offsetLeft+(b.offsetWidth-bande.clientWidth)/2
    adresse(p.id)
    // Garder le couple précédent à l'écran jusqu'au décodage des deux images.
    // Les crédits et le lien de téléchargement suivent toujours le couple visible.
    ecran.setAttribute('aria-busy','true')
    attente.textContent=''
    if (cadre.hidden) presenter(p)
    message=setTimeout(()=>{ attente.textContent='Chargement…' },420)
    rappel=setTimeout(async()=>{
      if (vue!==edition) return
      const duo = [q('.ep-reel'),q('.ep-modele')].map(img=>img.cloneNode(false))
      duo[0].alt=p.title
      duo[1].alt='Rendu 3D · '+p.titre
      duo[0].src=nomImage(p.id)
      duo[1].src=rendu(p.id)
      try {
        await Promise.all(duo.map(im=>im.decode()))
        if (vue!==edition) return
        gestesFinis()
        presenter(p)
        q('.ep-reel').replaceWith(duo[0])
        q('.ep-modele').replaceWith(duo[1])
        ratio=duo[0].naturalWidth/duo[0].naturalHeight
        x=y=0
        zoom=1
        separer(p.id==='duplex-3'?65:50)
        cadre.hidden=false
        attente.textContent=''
        cadrer()
      } catch {
        if (vue!==edition) return
        presenter(p)
        cadre.hidden=true
        attente.textContent='Ces images sont indisponibles.'
      } finally {
        if (vue===edition) {
          clearTimeout(message)
          ecran.setAttribute('aria-busy','false')
        }
      }
    },25)
  }

  function ouvrir(i) {
    for (const img of bande.querySelectorAll('[data-src]')) {
      img.src=img.dataset.src
      delete img.dataset.src
    }
    boite.showModal()
    choisir(i)
    controle('fermer').focus({preventScroll:true})
  }

  function gestesFinis() {
    clearTimeout(toucher)
    doigts.clear()
    geste=''
    origine=dernier=ancrage=null
  }

  function fermer(historique=true) {
    edition++
    clearTimeout(message)
    clearTimeout(rappel)
    gestesFinis()
    if (historique) adresse(null)
    if (boite.open) boite.close()
    cadre.hidden=true
    for (const img of cadre.querySelectorAll('img')) img.removeAttribute('src')
  }

  if(!cleInitiale)ecouter(bouton,'click',()=>ouvrir(index))
  ecouter(boite,'cancel',e=>{ e.preventDefault(); fermer() })
  ecouter(boite,'click',e=>{
    const b=e.target.closest('button')
    if (!b) return
    clearTimeout(toucher)
    if (b.hasAttribute('data-cliche')) return choisir(boutons.indexOf(b))
    switch (b.dataset.etude) {
      case 'avant': choisir(index-1); break
      case 'apres': choisir(index+1); break
      case 'paire': disposer(!paire); break
      case 'photo':
      case 'maquette': {
        const part=b.dataset.etude==='photo'?100:0
        const seule=!paire && partage===part
        if (paire) disposer(false)
        separer(seule?50:part)
        break
      }
      case 'fermer': fermer(); break
      case 'reset': placer(1); separer(50); break
      case 'plus': placer(zoom*1.5); break
      case 'moins': placer(zoom/1.5); break
    }
  })
  ecouter(boite,'keydown',e=>{
    if (e.altKey||e.ctrlKey||e.metaKey) return
    clearTimeout(toucher)
    const k=e.key
    if (e.target===seuil && ['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(k)) {
      e.preventDefault()
      const pas=e.shiftKey?1:5
      separer(k==='Home'?0:k==='End'?100:partage+(['ArrowRight','ArrowUp'].includes(k)?pas:-pas))
      return
    }
    if (e.shiftKey && k.startsWith('Arrow') && zoom>1) {
      e.preventDefault()
      placer(zoom,0,0,55*((k==='ArrowLeft')-(k==='ArrowRight')),55*((k==='ArrowUp')-(k==='ArrowDown')))
      return
    }
    const a=({d:'paire',D:'paire',ArrowLeft:'avant',ArrowRight:'apres','+':'plus','=':'plus','-':'moins','0':'reset'})[k]
    if (a) { e.preventDefault(); controle(a).click() }
  })

  function panneau(e) {
    if (!paire) return cadre
    const r=cadre.getBoundingClientRect()
    const premier=cases.nx===2 ? e.clientX<r.left+r.width/2 : e.clientY<r.top+r.height/2
    return premier?photo:modele
  }
  function point(e) {
    const r=(ancrage||panneau(e)).getBoundingClientRect()
    return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2}
  }
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  const comparerIci=p=>separer((.5+p.x/cadre.getBoundingClientRect().width)*100)
  ecouter(cadre,'wheel',e=>{
    e.preventDefault()
    clearTimeout(toucher)
    const p=point(e)
    placer(zoom*Math.exp(-limite(e.deltaY,-140,140)*.0026),p.x,p.y)
  },{passive:false})
  ecouter(cadre,'pointerdown',e=>{
    if (e.button!==0||e.target.closest('button')||doigts.size>=2) return
    clearTimeout(toucher)
    // Garder le même repère si le doigt traverse la séparation.
    if (!doigts.size) ancrage=panneau(e)
    const p=point(e)
    cadre.setPointerCapture(e.pointerId)
    doigts.set(e.pointerId,p)
    if (doigts.size===2) { geste='pince'; dernier=origine=null; return }
    origine=p
    geste=e.target.closest('[role=slider]')?'partage':!paire && zoom===1?'attente':'pan'
  })
  ecouter(cadre,'pointermove',e=>{
    const avant=doigts.get(e.pointerId)
    if (!avant) return
    const p=point(e)
    doigts.set(e.pointerId,p)
    if (doigts.size===2) {
      const autre=[...doigts].find(([id])=>id!==e.pointerId)[1]
      placer(zoom*distance(p,autre)/Math.max(1,distance(avant,autre)),
             (avant.x+autre.x)/2,(avant.y+autre.y)/2,(p.x-avant.x)/2,(p.y-avant.y)/2)
      return
    }
    if (geste==='attente') {
      if (distance(origine,p)<6) return
      geste='partage'
    }
    if (geste==='partage') comparerIci(p)
    else placer(zoom,0,0,p.x-avant.x,p.y-avant.y)
  })
  ecouter(cadre,'pointerup',e=>{
    if (!doigts.delete(e.pointerId)) return
    if (doigts.size) { geste='pan'; return }
    const p=point(e)
    if (origine && distance(origine,p)<8) {
      const t=performance.now()
      if (dernier && dernier.cible===ancrage && t-dernier.t<330 && distance(dernier,p)<24) {
        placer(zoom>1?1:2.5,p.x,p.y)
        dernier=null
      } else {
        dernier={...p,t,cible:ancrage}
        if (geste==='attente') toucher=setTimeout(()=>comparerIci(p),335)
      }
    } else dernier=null
    origine=ancrage=null
  })
  for (const event of ['pointercancel','lostpointercapture']) {
    ecouter(cadre,event,e=>{if (doigts.has(e.pointerId)) gestesFinis()})
  }

  const params=new URL(location.href).searchParams
  if (cleInitiale || (params.has('etude') && !params.has('photo'))) {
    const i=serie.findIndex(p=>p.id===(cleInitiale||params.get('etude')))
    if (i>=0) ouvrir(i)
    else {
      adresse(null)
      annoncer('Cette comparaison est indisponible.')
    }
  }
  return ()=>{ taille.disconnect(); fermer(false) }
}
