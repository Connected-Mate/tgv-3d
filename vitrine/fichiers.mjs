import {dessin} from './icones.mjs'
import {brut,github as depot,revision} from './chemins.mjs'

const $=s=>document.querySelector(s)
const edition='v1.4'
const version=depot+'/releases/download/'+edition+'/'
const numero=n=>String(n).padStart(2,'0')
const mo=n=>(n/1e6).toLocaleString('fr-FR',{maximumFractionDigits:n>=1e7?0:1})+' Mo'

async function tailles(){
  const rep=await fetch(new URL('fichiers.json',import.meta.url),{cache:'no-cache'})
  if(!rep.ok)throw new Error('Inventaire absent')
  return rep.json()
}
function entree(inventaire,chemin,titre){
  const n=inventaire[chemin]
  if(!n)return ''
  const extension=chemin.split('.').pop()
  const nom=chemin.split('/').pop()
  const forme={glb:'GLB',blend:'Blender',usdz:'USDZ',mp4:'MP4'}[extension]
  const libelle=titre+' · '+forme+' · '+mo(n.octets)
  const distant=brut && (chemin.startsWith('usdz/') || chemin.startsWith('blender/'))
  const href=distant ? (n.publication ? version+encodeURIComponent(nom) : brut+chemin) : chemin
  const attributs=distant ? 'target="_blank" rel="noopener"' : n.publication ? 'download data-distante="1"' : 'download'
  return `<a class="format" data-nom="${nom}" ${attributs}
    href="${href}" aria-label="Télécharger ${libelle}" title="${libelle}">
    <strong>${forme}</strong><small>${mo(n.octets)}</small>${dessin('charge',16)}</a>`
}
function bandeAnnonce(nom,forme,proportions,taille){
  const libelle='Du studio aux Alpes · '+forme+' '+proportions+' · MP4 · '+mo(taille)
  return `<a class="format" data-film="${nom}" href="${version}TGV-3D-${nom}.mp4" target="_blank" rel="noopener"
    aria-label="Télécharger ${libelle}" title="${libelle}">
    <strong>${forme}</strong><small>${proportions} · ${mo(taille)}</small>${dessin('charge',16)}</a>`
}
function groupe(table,chemins,titre,legende){
  const liens=chemins.map(f=>entree(table,f,titre)).join('')
  return liens?`<li class="f-ligne"><div><h3>${titre}</h3><span>${legende}</span></div>
    <div class="f-exports">${liens}</div></li>`:''
}
const exts=(id,blend=true)=>['glb/'+id+'.glb','usdz/'+id+'.usdz',...(blend?['blender/'+id+'.blend']:[])]
function espaces(spec){
  const double=spec.decks===2
  return [['poste','Poste de conduite','Pupitre et cabine'],['salon-1','Première',double?'Salle haute':'Salle voyageurs'],
    ...(double?[['salon-bas-1','Première','Salle basse']]:[]),
    ['salon-2','Seconde',double?'Salle haute':'Salle voyageurs'],
    ...(double?[['salon-bas-2','Seconde','Salle basse']]:[]),
    ['bar',spec.id==='m'?'Le Bistro':'Voiture-bar',spec.id==='m'?'Comptoir et mezzanine':'Espace de restauration'],
    ['fauteuil-1','Siège de première','Fauteuil seul'],['fauteuil-2','Siège de seconde','Fauteuil seul']]
}
function choixPiece(rame){
  const options=['M1 · Motrice de tête',...rame.caisses.map(({n})=>{
    const mixte=n===1&&rame.decks===1||n===3&&['m','oceane'].includes(rame.id)
    const type=mixte?'Première et seconde':n===4?(rame.id==='m'?'Le Bistro':'Voiture-bar'):n<4?'Première':'Seconde'
    return 'R'+numero(n)+' · '+type
  }),'M2 · Motrice arrière']
  return `<section class="f-pieces" aria-labelledby="f-titre-piece">
    <div>
      <h2 id="f-titre-piece" class="f-rubrique"><label for="f-piece">Motrices et voitures</label></h2>
      <p id="f-contenu-piece"></p>
    </div>
    <div class="f-commandes">
      <select id="f-piece" aria-describedby="f-contenu-piece">${options.map((nom,i)=>`<option value="${i}">${nom}</option>`).join('')}</select>
      <a id="f-voir-piece">${dessin('vue',18)}Aperçu 3D</a>
      <button id="f-extraire" type="button" class="bouton">${dessin('charge',17)}Exporter en GLB</button>
    </div>
    <div class="f-resultat">
      <span id="f-etat-piece" role="status"></span>
      <a id="f-enregistrer" hidden>Enregistrer à nouveau</a>
    </div>
  </section>`
}
function activerPieces(rame,signal,position,choisirPiece){
  const choix=$('#f-piece'),bouton=$('#f-extraire'),lien=$('#f-enregistrer'),etat=$('#f-etat-piece')
  let tache=null
  function arreter(){
    tache?.terminate()
    tache=null
    bouton.disabled=false
  }
  function vider(){
    arreter()
    if(!lien.hidden)URL.revokeObjectURL(lien.href)
    lien.removeAttribute('href')
    lien.hidden=true
    etat.textContent=''
  }
  function actualiser(){
    vider()
    const index=Number(choix.value),voiture=rame.caisses[index-1]
    $('#f-contenu-piece').textContent='Deux bogies'+(voiture?.porte?' · Portes et marchepieds animés':voiture?' · Sans portes voyageurs':' · Motrice seule')
    $('#f-voir-piece').setAttribute('aria-label','Aperçu 3D sur la rame · '+choix.selectedOptions[0].textContent)
    $('#f-voir-piece').href='?rame='+rame.id+'&voiture='+index+(voiture?'&point=voiture':'')+'#volume'
  }
  function echec(){
    arreter()
    etat.textContent='Export impossible. Vérifiez que le GLB de la rame est disponible et réessayez.'
  }
  function exporter(){
    if(!lien.hidden)return lien.click()
    bouton.disabled=true
    etat.textContent='Préparation du GLB…'
    try{
      const worker=new Worker(new URL('./extraire.mjs',import.meta.url),{type:'module'})
      tache=worker
      worker.onerror=worker.onmessageerror=()=>{if(tache===worker)echec()}
      worker.onmessage=({data})=>{
        if(tache!==worker)return
        if(data.erreur)return echec()
        arreter()
        try{
          const blob=new Blob([data.fichier],{type:'model/gltf-binary'})
          lien.download=rame.id+'-'+data.code+'.glb'
          lien.href=URL.createObjectURL(blob)
          lien.hidden=false
          etat.textContent=lien.download+' prêt · '+mo(blob.size)
        }catch{return echec()}
        lien.click()
      }
      worker.postMessage({rame,index:Number(choix.value)})
    }catch{echec()}
  }
  choix.value=String(position)
  choix.addEventListener('change',()=>{
    actualiser()
    choisirPiece(Number(choix.value))
  },{signal})
  bouton.addEventListener('click',exporter,{signal})
  window.addEventListener('pagehide',vider,{signal})
  signal.addEventListener('abort',vider,{once:true})
  actualiser()
}
const titreModule=(id,lib)=>`<h2 class="f-rubrique" id="${id}">${lib}</h2>`
export function fichiers({rame,rames,choisir,annoncer,position,choisirPiece}) {
  const cadre=$('#fichiers')
  const abort=new AbortController()
  let ferme=false
  const {name,number,id}=rame
  const sousTitre=rame.cars+' voitures · '+rame.length.toLocaleString('fr-FR')+' m'
  cadre.innerHTML=`<div class="f-intro">
    <div class="f-principal"><p class="reference">TGV 3D</p><h1>Les TGV pour vos projets</h1>
    <p>Les cinq rames et leurs intérieurs à l’échelle réelle. La voie et la caténaire peuvent se réutiliser séparément.</p></div>
    <a class="bouton f-guide" href="README.md" download>${dessin('charge',17)}Guide des fichiers</a></div>
    <nav class="f-rames" aria-label="Maquettes par rame">${rames.map(r=>`<button class="filtre" data-choisir="${r.id}" aria-pressed="${id===r.id}">${r.name}</button>`).join('')}</nav>
    <div id="f-liste" aria-live="polite"><p>Lecture de la collection…</p></div>`
  const remplir=async()=>{
    const info=await tailles()
    if(ferme)return
    const liste=$('#f-liste')
    liste.innerHTML=`<div class="f-ouverture">
      <figure><img src="planches/${id}-studio-fond-motrice.webp" alt="Motrice ${number} en studio">
      <figcaption>${rame.series} <b>·</b> Rame ${number}</figcaption></figure>
      <div class="f-serie"><p class="reference">${sousTitre}</p>
        <h2>${name}</h2>
        <ul class="f-table">
        ${groupe(info,exts(id),'Rame animée','Portes et marchepieds · 12 s (6 s par côté)')}
        ${groupe(info,['blender/studio/'+id+'.blend'],'Scènes de studio','Extérieurs et intérieurs · Blender 5.2')}
        </ul>
        <div class="f-actions"><a href="?rame=${id}#volume">${dessin('vue',18)}Voir en 3D</a>
        <button data-action="profil" aria-haspopup="dialog">${dessin('loupe',18)}Profil HD</button>
        <a href="planches/${id}-raccord.png" download>${dessin('charge',17)}Profil de la motrice</a>
        <a href="rames/tgv-${id}/">Fiche de la rame <span aria-hidden="true">↗</span></a></div>
      </div>
    </div>
    ${choixPiece(rame)}
    <div class="f-sections">
      <div>${titreModule('f-parc','Les cinq rames')}<ul class="f-table">
        ${groupe(info,['usdz/flotte.usdz','blender/flotte.blend'],'Flotte complète','Les cinq trains côte à côte')}
        <li class="f-ligne"><div><h3>Archive complète</h3><span>Toute la collection · GitHub</span></div>
          <a class="format" id="f-archive" href="${version}tgv-3d.zip" target="_blank" rel="noopener"
            aria-label="Télécharger l’archive complète au format ZIP sur GitHub"><strong>ZIP</strong><small>${edition}</small>${dessin('charge',16)}</a></li>
      </ul>
      ${titreModule('f-bande','Du studio aux Alpes')}<ul class="f-table" aria-labelledby="f-bande">
        <li class="f-ligne"><div><h3>TGV M, Duplex et Atlantique</h3><span>MP4 · Full HD · 15 s · sans son</span></div>
          <div class="f-exports">
            ${bandeAnnonce('paysage','Paysage','16:9',34081198)}
            ${bandeAnnonce('vertical','Vertical','9:16',31324929)}
          </div></li>
      </ul>
      <p class="f-placement"><a href="${depot}/blob/${edition}/LICENCES.md#du-studio-aux-alpes" target="_blank" rel="noopener">Crédit à reprendre pour la vidéo</a></p>
      ${titreModule('f-infra','Infrastructure')}<ul class="f-table">
        ${groupe(info,exts('voie'),'Voie ferrée','Module de 48 m · rails et ballast')}
        ${groupe(info,exts('catenaire'),'Caténaire','Module de 48 m · poteau et fils')}
      </ul>
      <p class="f-placement">Les modèles sont en mètres. L’axe X suit la voie. La verticale est Y en GLB et USDZ, Z dans Blender.<br>
        <a id="f-reprise" href="${depot}/blob/${revision||'main'}/forge/REPRISE.md" target="_blank" rel="noopener">Guide de placement sur GitHub</a></p>
      <details class="f-details"><summary>Quel format choisir ?</summary>
        <p>Le GLB s’ouvre dans les outils compatibles glTF. Le fichier USDZ se consulte en 3D sur les appareils Apple. La lecture des animations dépend du logiciel.</p>
        <p>Les fichiers Blender permettent de modifier les pièces. Les scènes de studio incluent les matières et les caméras de prise de vue.</p>
        <p>Les modèles USDZ et les fichiers Blender se téléchargent depuis GitHub sur le site en ligne.</p>
        <a href="vitrine/fichiers.json" download>Empreintes SHA-256 des modèles</a>
      </details></div>
      <div>${titreModule('f-espaces','À bord du '+name)}
        <ul class="f-table">${espaces(rame).map(([k,t,l])=>groupe(info,exts(id+'-'+k,false),t,l)).join('')}</ul></div>
    </div>`
    activerPieces(rame,abort.signal,position,choisirPiece)
    const grands=[...liste.querySelectorAll('[data-distante]')]
    await Promise.all(grands.map(async a=>{
      const rep=await fetch(a.href,{method:'HEAD',signal:abort.signal}).catch(()=>null)
      if(!ferme&&!rep?.ok){
        a.removeAttribute('download')
        a.href=version+encodeURIComponent(a.dataset.nom)
        a.target='_blank';a.rel='noopener'
        a.title+=' · GitHub'
      }
    }))
  }
  remplir().catch(e=>{if(!ferme){$('#f-liste').textContent='La liste de fichiers est indisponible.';annoncer(e.message)}})
  cadre.addEventListener('click',e=>{
    const choix=e.target.closest('[data-choisir]')
    if(choix)choisir(choix.dataset.choisir)
  },{signal:abort.signal})
  return ()=>{ferme=true;abort.abort();cadre.replaceChildren()}
}

const chapitres=[['atlantique',0],['reseau',9],['duplex',15],['oceane',24],['m',33]]
export function film({rames,annoncer}){
  const cadre=$('#film'),vue=matchMedia('(orientation:portrait)')
  const controle=new AbortController()
  const {signal}=controle
  let lecteur,temps=0,vertical=vue.matches,enCours=false,choix=false,vitesse=1,charge=false
  const nom=id=>rames.find(r=>r.id===id).name
  const preparer=async()=>{
    const info=await tailles()
    if(signal.aborted)return
    const paysage='films/flotte.mp4',tel='films/flotte-mobile.mp4'
    if(!info[paysage]||!info[tel]){
      cadre.innerHTML=`<div class="f-attente"><p class="reference">TGV 3D</p>
        <h1>Les cinq TGV</h1><p>Le montage du film est en cours.</p>
        <a class="bouton" href="#photos">${dessin('image')}Ouvrir la photothèque</a></div>`
      return
    }
    cadre.innerHTML=`<div class="f-cinema">
      <header><h1>Les cinq TGV</h1><span id="f-repere">48 s · 16 plans</span>
      <div class="f-options"><div class="f-pas" role="group" aria-label="Image par image">
        <button type="button" aria-keyshortcuts="," aria-label="Image précédente" title="Image précédente (,)" id="f-moins">${dessin('imageMoins',18)}</button>
        <button type="button" aria-keyshortcuts="." aria-label="Image suivante" title="Image suivante (.)" id="f-plus">${dessin('imagePlus',18)}</button>
      </div><button class="filtre" id="f-alt">Changer de format</button>
      <button class="filtre" id="f-vitesse" title="Vitesse de lecture">1 ×</button>
      <a class="format" id="f-film-fichier" aria-label="Télécharger le film" download>${dessin('charge',18)}<span>Télécharger</span></a></div></header>
      <video playsinline muted controls preload="metadata" aria-label="Film muet de l’Atlantique à l’heure bleue du TGV M"></video>
      <nav class="f-plans" aria-label="Chapitres du film">${chapitres.map(([id,n])=>`<button data-debut="${n}"><span>00:${numero(n)}</span> ${nom(id)}</button>`).join('')}</nav></div>`
    lecteur=cadre.querySelector('video')
    const cadence=25,derniere=1200-1,repere=$('#f-repere')
    const points=Array.from(cadre.querySelectorAll('[data-debut]'))
    const position=()=>charge?lecteur.currentTime:temps
    const image=()=>Math.min(derniere,Math.max(0,Math.floor(position()*cadence+.000001)))
    const indiquer=()=>{
      const k=points.filter(p=>+p.dataset.debut<=position()).at(-1)
      if(k&&!k.hasAttribute('aria-current')){
        points.forEach(b=>b.removeAttribute('aria-current'))
        k.setAttribute('aria-current','true')
        const rail=k.parentElement
        rail.scrollLeft=k.offsetLeft-(rail.clientWidth-k.offsetWidth)/2
      }
      repere.textContent=(charge?lecteur.paused:!enCours)&&position()>0?
        'Image '+(image()+1)+' / 1 200':'48 s · 16 plans'
    }
    const changer=()=>{
      // Ne pas reprendre le temps nul provisoire du nouveau décodeur si
      // l’écran pivote deux fois de suite avant la fin du chargement.
      if(charge){
        temps=lecteur.currentTime
        enCours=!lecteur.paused
      }
      charge=false
      const cible=vertical?tel:paysage
      $('#f-alt').textContent=vertical?'Paysage':'Portrait'
      $('#f-film-fichier').href=cible
      lecteur.poster=cible.replace('.mp4','.jpg')
      lecteur.src=cible
      lecteur.defaultPlaybackRate=vitesse
      lecteur.load()
    }
    lecteur.addEventListener('loadedmetadata',()=>{
      if(lecteur.readyState===0)return
      charge=true
      lecteur.currentTime=temps
      lecteur.playbackRate=vitesse
      if(enCours)lecteur.play().catch(()=>{})
      indiquer()
    },{signal})
    lecteur.addEventListener('error',()=>{if(!signal.aborted)annoncer('Vidéo indisponible.')},{signal})
    $('#f-alt').addEventListener('click',()=>{choix=true;vertical=!vertical;changer()},{signal})
    $('#f-vitesse').addEventListener('click',e=>{
      vitesse=vitesse===1?.5:vitesse===.5?.25:1
      lecteur.playbackRate=vitesse
      e.currentTarget.textContent=String(vitesse).replace('.',',')+' ×'
    },{signal})
    vue.addEventListener('change',()=>{if(!choix){vertical=vue.matches;changer()}},{signal})
    const aller=(t,jouer)=>{
      temps=t
      enCours=jouer
      if(charge){
        if(!jouer)lecteur.pause()
        lecteur.currentTime=t
        if(jouer)lecteur.play().catch(()=>{})
      }
      indiquer()
    }
    const pas=avance=>{
      // Viser le milieu d'une exposition pour ne pas retomber sur le
      // dernier échantillon de l'image précédente au décodage H.264.
      const k=image()+avance
      if(k<0||k>derniere){
        // Un second seek sur la dernière exposition peut envoyer le décodeur
        // au-delà de la dernière image et réafficher le début de la vidéo.
        enCours=false
        if(charge)lecteur.pause()
        indiquer()
        return
      }
      aller((k+.5)/cadence,false)
    }
    $('#f-moins').addEventListener('click',()=>pas(-1),{signal})
    $('#f-plus').addEventListener('click',()=>pas(1),{signal})
    document.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented||!['.',','].includes(e.key)
        ||e.target.matches('input,select,textarea,[contenteditable]')||document.querySelector('dialog[open]'))return
      e.preventDefault()
      pas(e.key==='.'?1:-1)
    },{signal})
    for(const b of points)b.addEventListener('click',()=>aller(+b.dataset.debut,true),{signal})
    for(const type of ['timeupdate','seeked','pause','play'])
      lecteur.addEventListener(type,indiquer,{signal})
    indiquer()
    changer()
  }
  preparer().catch(e=>{if(!signal.aborted)annoncer(e.message)})
  return ()=>{controle.abort();if(lecteur){lecteur.pause();lecteur.removeAttribute('src');lecteur.load()}cadre.replaceChildren()}
}
