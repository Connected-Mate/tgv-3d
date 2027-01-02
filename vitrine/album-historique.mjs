import {brut} from './chemins.mjs'
import {dessin} from './icones.mjs'
import {anciennes} from './studio/chronologie.mjs'

const prises=[
  ['avant','Motrice de tête','Vue de trois quarts de la rame'],
  ['face','De face','Nez et optiques de la motrice'],
  ['cabine','Fenêtre de conduite','Vitrage latéral et numéro de la rame'],
  ['profil','Motrice de profil','Flanc de la motrice de tête'],
  ['raccord','Motrice et voiture 1','Sigle TGV et raccord à la première voiture'],
  ['porte','Accès de première classe','Porte de première classe ouverte, vue du quai'],
  ['bar','Voiture-bar','Extérieur de la quatrième voiture'],
  ['nuit','Feux de nuit','Motrice éclairée, phares allumés']
]
const borne=(n,min,max)=>Math.max(min,Math.min(max,n))
const numero=i=>String(i+1).padStart(2,'0')
const bouton=(id,icone,nom,t=20)=>`<button type="button" data-album="${id}" title="${nom}"
  aria-label="${nom}">${dessin(icone,t)}</button>`

// Le tirage en pleine résolution appartient à la même révision que la
// visionneuse. Dans l’archive locale les deux tailles sont autonomes.
export function tiragesHistoriques(id){
  if(!anciennes.includes(id))throw new RangeError('Rame historique inconnue')
  return prises.map(([code,titre,description])=>{
    const chemin=`historique/photos/${id}/${code}.webp`
    return {code,titre,description,
      apercu:new URL(`memoire/${id}/${code}.webp`,import.meta.url).href,
      original:brut?brut+chemin:new URL('../'+chemin,import.meta.url).href}
  })
}

// Coordonnées en pixels CSS, origine au centre du cadre. Lors d’un pincement,
// le détail sous le milieu des deux doigts doit suivre ce milieu à l’écran.
export function cadrerTirage(l,h,avant,z,px=0,py=0,dx=0,dy=0){
  const largeur=Math.min(l,h*16/9),hauteur=largeur*9/16
  const zoom=borne(z,1,8)
  const mx=Math.max(0,(largeur*zoom-l)/2),my=Math.max(0,(hauteur*zoom-h)/2)
  return {largeur,hauteur,zoom,
    x:borne(px+(avant.x-px)*zoom/avant.zoom+dx,-mx,mx),
    y:borne(py+(avant.y-py)*zoom/avant.zoom+dy,-my,my)}
}

let fermerAlbum
export function ouvrirAlbum(rame,initial=0){
  const images=tiragesHistoriques(rame.id)
  fermerAlbum?.()
  const origine=document.activeElement
  const boite=document.createElement('dialog')
  boite.id='album-historique'
  boite.dataset.rame=rame.id
  boite.setAttribute('aria-labelledby','ah-nom ah-titre')
  boite.setAttribute('aria-describedby','ah-aide')
  boite.innerHTML=`
    <header>
      <div id="ah-nom"><span></span><span> · Tirages 3D</span></div>
      <div class="ah-legende" aria-live="polite" aria-atomic="true">
        <h2 id="ah-titre"></h2><span id="ah-compte"></span>
      </div>
    </header>
    <div class="ah-zoom" role="group" aria-label="Grossissement">
      ${bouton('moins','moins','Réduire (−)',18)}
      <button type="button" data-album="reset" title="Rétablir le cadrage (0)">100 %</button>
      ${bouton('plus','plus','Agrandir (+)',18)}
    </div>
    <div class="ah-actions">
      <a id="ah-original">${dessin('charge',18)}<span>Télécharger</span><strong>4K</strong></a>
      ${bouton('fermer','retirer','Fermer l’album (Échap)',22)}
    </div>
    <div class="ah-scene">
      <div class="ah-cadre" tabindex="0" role="group" aria-label="Image à explorer" aria-describedby="ah-aide">
        <div class="ah-tirage"></div>
      </div>
      <p id="ah-aide">Flèches gauche et droite pour changer de vue, double-clic ou touches plus et moins pour zoomer,
        Maj et flèches pour déplacer l’image. Sur écran tactile, balayez, pincez ou touchez deux fois.</p>
      <div class="ah-etat" hidden>
        <span role="status"></span>
        <button type="button" data-album="relire">Réessayer</button>
      </div>
    </div>
    <footer>
      ${bouton('precedent','precedent','Vue précédente (←)')}
      <div class="ah-bande" role="group" aria-label="Huit vues de la rame">
        ${images.map(({titre},i)=>`<button type="button" data-prise="${i}" title="${titre}"
          aria-label="Vue ${i+1} · ${titre}"><img width="96" height="54" alt="" draggable="false">
          <span hidden>${numero(i)}</span></button>`).join('')}
      </div>
      ${bouton('suivant','suivant','Vue suivante (→)')}
    </footer>`
  const $=s=>boite.querySelector(s)
  const outil=id=>$(`[data-album="${id}"]`)
  const cadre=$('.ah-cadre'), tirage=$('.ah-tirage'), lien=$('#ah-original')
  const bande=$('.ah-bande'), vignettes=[...bande.children], etat=$('.ah-etat')
  const nom=rame.name+' · Rame '+rame.number
  $('#ah-nom span').textContent=nom
  outil('fermer').autofocus=true
  const doigts=new Map()
  let index,dimensions,vue={zoom:1,x:0,y:0},depart,dernier,action
  let petit,grand,delai,attente,revision=0

  function placer(z=vue.zoom,...args){
    vue=cadrerTirage(dimensions.width,dimensions.height,vue,z,...args)
    tirage.style.width=vue.largeur+'px'
    tirage.style.height=vue.hauteur+'px'
    tirage.style.transform=`translate(${vue.x}px,${vue.y}px) scale(${vue.zoom})`
    cadre.classList.toggle('ah-agrandi',vue.zoom>1)
    const taux=Math.round(vue.zoom*100)+' %'
    outil('reset').textContent=taux
    outil('reset').setAttribute('aria-label',taux+' · Rétablir le cadrage')
    outil('moins').disabled=vue.zoom<=1
    outil('plus').disabled=vue.zoom>=8
  }
  function centrer(){
    const b=vignettes[index]
    bande.scrollLeft=b.offsetLeft+(b.offsetWidth-bande.clientWidth)/2
  }
  const taille=new ResizeObserver(()=>{
    if(!boite.open)return
    dimensions=cadre.getBoundingClientRect()
    const ratio=Math.min(dimensions.width,dimensions.height*16/9)/(vue.largeur||1)
    vue.x*=ratio;vue.y*=ratio
    placer();centrer()
  })
  function liberer(){
    revision++
    clearTimeout(delai);clearTimeout(attente)
    for(const source of [petit,grand]){
      if(!source)continue
      source.onload=source.onerror=null
      source.removeAttribute('src')
    }
    petit=grand=null
    tirage.replaceChildren()
    doigts.clear();action=dernier=null
  }
  function fermer(){
    if(!boite.isConnected)return
    taille.disconnect();liberer()
    for(const b of vignettes)b.querySelector('img').removeAttribute('src')
    if(boite.open)boite.close()
    boite.remove()
    fermerAlbum=null
    if(origine?.isConnected)origine.focus({preventScroll:true})
  }

  function message(texte='',erreur=false){
    etat.hidden=!texte
    etat.querySelector('span').textContent=texte
    outil('relire').hidden=!erreur
  }
  function choisir(i,relire=false){
    i=(i+images.length)%images.length
    if(index===i&&!relire)return
    liberer()
    index=i
    const {titre,code,description,apercu,original}=images[i]
    $('#ah-titre').textContent=titre
    $('#ah-compte').textContent=numero(i)+' / '+numero(images.length-1)
    function proposer(hd){
      const disponible=hd||petit?.naturalWidth
      lien.toggleAttribute('hidden',!disponible)
      if(!disponible){lien.removeAttribute('href');return}
      lien.href=hd?original:apercu
      lien.setAttribute('aria-label',(hd?'Télécharger en 4K':'Télécharger l’aperçu')+' · '+titre)
      lien.querySelector('strong').textContent=hd?'4K':'Aperçu'
      if(hd&&brut){
        lien.target='_blank';lien.rel='noopener';lien.removeAttribute('download')
      }else{
        lien.removeAttribute('target')
        lien.download=`tgv-${rame.id}-${code}-${hd?'4k':'apercu'}.webp`
      }
    }
    proposer(true)
    const suivre=bande.contains(document.activeElement)
    vignettes.forEach((b,j)=>{
      b.setAttribute('aria-pressed',j===i)
      b.tabIndex=j===i?0:-1
    })
    if(suivre)vignettes[i].focus({preventScroll:true})
    else if(document.activeElement===outil('relire'))cadre.focus({preventScroll:true})
    if(relire&&vignettes[i].querySelector('img').hidden)vignettes[i].querySelector('img').src=apercu
    centrer();placer(1);message()
    // Changer de vue coupe la lecture en cours. Aucun tirage 4K
    // voisin n’est préchargé ni conservé en arrière-plan.
    const version=revision
    function indisponible(){
      clearTimeout(attente)
      proposer(false)
      message(petit?.naturalWidth?'Aperçu seul · 4K indisponible':'Tirage indisponible',true)
    }
    const charger=(url,hd)=>{
      const photo=new Image()
      photo.draggable=false
      photo.alt=nom+' · '+description
      photo.decoding='async'
      photo.fetchPriority='high'
      photo.onload=async()=>{
        try{await photo.decode()}catch{/* Le navigateur peut déjà l’avoir peinte. */}
        if(version!==revision||!boite.open||(!hd&&grand?.parentNode))return
        tirage.replaceChildren(photo)
        if(hd){clearTimeout(attente);message()}
        else if(grand?.complete&&!grand.naturalWidth)indisponible()
      }
      photo.onerror=()=>{
        if(version===revision&&hd)indisponible()
      }
      photo.src=url
      return photo
    }
    petit=charger(apercu,false)
    delai=setTimeout(()=>{grand=charger(original,true)},110)
    attente=setTimeout(()=>message('Chargement de la 4K…'),540)
  }
  vignettes.forEach((b,i)=>{
    const image=b.querySelector('img')
    image.fetchPriority='low'
    image.onload=()=>{image.hidden=false;b.querySelector('span').hidden=true}
    image.onerror=()=>{image.hidden=true;b.querySelector('span').hidden=false}
    image.src=images[i].apercu
    b.onclick=()=>choisir(i)
  })
  const commandes={
    fermer,relire:()=>choisir(index,true),
    precedent:()=>choisir(index-1),suivant:()=>choisir(index+1),
    moins:()=>placer(vue.zoom/1.5),plus:()=>placer(vue.zoom*1.5),reset:()=>placer(1)
  }
  for(const [id,fn] of Object.entries(commandes))outil(id).onclick=fn
  boite.onkeydown=e=>{
    e.stopPropagation()
    if(e.ctrlKey||e.metaKey||e.altKey)return
    const k=e.key
    if(e.shiftKey&&k.startsWith('Arrow')&&vue.zoom>1){
      placer(vue.zoom,0,0,60*((k==='ArrowLeft')-(k==='ArrowRight')),60*((k==='ArrowUp')-(k==='ArrowDown')))
    }else if(k==='ArrowLeft'||k==='PageUp')commandes.precedent()
    else if(k==='ArrowRight'||k==='PageDown')commandes.suivant()
    else if(k==='Home'||k==='End')choisir(k==='Home'?0:images.length-1)
    else if(k==='+'||k==='=')commandes.plus()
    else if(k==='-'||k==='−')commandes.moins()
    else if(k==='0')commandes.reset()
    else return
    e.preventDefault()
  }
  const point=e=>({x:e.clientX-dimensions.left-dimensions.width/2,
                   y:e.clientY-dimensions.top-dimensions.height/2,t:e.timeStamp})
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
  cadre.addEventListener('wheel',e=>{
    e.preventDefault()
    const p=point(e),pas=e.deltaY*(e.deltaMode?16:e.ctrlKey?4:1)
    placer(vue.zoom*Math.exp(-borne(pas,-160,160)*.0027),p.x,p.y)
  },{passive:false})
  cadre.onpointerdown=e=>{
    if(e.button!==0||doigts.size>=2)return
    cadre.setPointerCapture(e.pointerId)
    doigts.set(e.pointerId,point(e))
    if(doigts.size===2){action='pincer';dernier=null;return}
    depart=point(e);action='appui'
  }
  cadre.onpointermove=e=>{
    const avant=doigts.get(e.pointerId)
    if(!avant)return
    const p=point(e)
    doigts.set(e.pointerId,p)
    if(doigts.size===2){
      const autre=[...doigts].find(([id])=>id!==e.pointerId)[1]
      placer(vue.zoom*distance(p,autre)/Math.max(1,distance(avant,autre)),
        (avant.x+autre.x)/2,(avant.y+autre.y)/2,(p.x-avant.x)/2,(p.y-avant.y)/2)
    }else{
      if(action==='appui'&&distance(p,depart)>9)action=vue.zoom===1?'balayer':'deplacer'
      if(vue.zoom>1)placer(vue.zoom,0,0,p.x-avant.x,p.y-avant.y)
    }
  }
  cadre.onpointerup=e=>{
    if(!doigts.delete(e.pointerId)||doigts.size)return
    const p=point(e),dx=p.x-depart.x
    const balayage=action==='balayer'||(action==='appui'&&vue.zoom===1)
    if(balayage&&Math.abs(dx)>borne(dimensions.width*.1,34,86)&&Math.abs(dx)>1.3*Math.abs(p.y-depart.y)){
      choisir(index-Math.sign(dx))
    }else if(action==='appui'&&p.t-depart.t<350&&distance(p,depart)<10){
      if(dernier&&p.t-dernier.t<360&&distance(dernier,p)<27){
        placer(vue.zoom>1?1:borne(dimensions.height/vue.hauteur,2.4,5),p.x,p.y)
        dernier=null
      }else dernier=p
    }else dernier=null
  }
  cadre.onpointercancel=cadre.onlostpointercapture=e=>{
    if(doigts.has(e.pointerId)){doigts.clear();action=dernier=null}
  }
  boite.onclose=fermer
  fermerAlbum=fermer
  document.body.append(boite)
  boite.showModal()
  dimensions=cadre.getBoundingClientRect()
  choisir(Number.isInteger(initial)&&initial>=0&&initial<images.length?initial:0)
  taille.observe(cadre)
  return boite
}
