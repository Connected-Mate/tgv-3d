// Visionneuse de la collection historique. Elle charge uniquement la rame
// choisie et partage le moteur plein format et les commandes de la collection.
import {brut,github,revision} from './chemins.mjs'
import {dessin} from './icones.mjs'
import {anciennes,etapes,mondes,rameHistorique,adresseStudio} from './studio/chronologie.mjs'

const nomRame={patrick:'Patrick',argent:'Atlantique'}
const formats={glb:['GLB','Web et logiciels 3D'],blend:['Blender','Scène modifiable'],usdz:['USDZ','Aperçu sur les appareils Apple']}
const angles={depart:'Motrice',nez:'Nez',toit:'Toit',roues:'Bogie',raccord:'Raccord',voiture:'Voiture',porte:'Porte',ensemble:'Rame entière'}
const trajet=(id,ext)=>'historique/'+id+'.'+ext
const formatsMo=n=>(n/1e6).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo'
const ressource=id=>anciennes.includes(id)?brut+trajet(id,'glb'):undefined
const mesures=n=>n.toLocaleString('fr-FR',{minimumFractionDigits:2})+' m'
const bout=(r,n)=>n===r.cars+1
const libelle=(r,n)=>n===0?'Motrice avant':bout(r,n)?'Motrice arrière':n===4?'Voiture-bar':'Voiture '+n
const rel=brut?'target="_blank" rel="noopener"':'download'
const icone=(cle,texte,action=cle,taille=20)=>`<button data-ph="${action}" title="${texte}" aria-label="${texte}">${dessin(cle,taille)}</button>`

export function cadrer(r,point,n){
  const pos=Number.isInteger(n)&&n>=0&&n<=r.cars+1?n:0
  if(point==='porte'||point==='voiture')return {point,numero:Math.min(r.cars,Math.max(1,pos))}
  if(point==='ensemble')return {point,numero:0}
  if(!Object.hasOwn(angles,point)&&pos>0&&!bout(r,pos))return {point:'voiture',numero:pos}
  return {point:Object.hasOwn(angles,point)?point:'depart',numero:bout(r,pos)?pos:0}
}
export function lectureInitiale(r,p){
  const decor=p.get('decor'),cote=p.get('sens')==='droite'?-1:1
  const options={voie:p.get('voie')==='1',catenaire:p.get('catenaire')==='1',feux:p.get('feux')!=='0',soir:p.get('ambiance')==='soir'}
  return {...cadrer(r,p.get('point'),Number(p.get('voiture'))),cote,options,
    ouvert:p.get('portes')==='ouvertes',cadre:p.get('cadre'),decor:mondes.includes(decor)?decor:'studio'}
}

function serie(r){
  const ancien=r.id==='patrick'
  const fond=ancien?'#ef6d29':'#b0bac4',baie=ancien?'#39404c':'#224980'
  const toit=ancien?'#636d79':'#8794a2'
  function silhouette(n){
    // Même échelle en X pour les dix et douze caisses, indépendamment
    // de la largeur de l'écran. Le bar et les deux extrémités ont leur profil.
    const motrice=n===0||bout(r,n),lon=motrice?r.power:r.caisses[n-1].length
    const l=lon*4,h=17
    const nom=libelle(r,n)
    const revers=bout(r,n)
    const bloc=(x,y,w,h,t,arr=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${arr}" fill="${t}"/>`
    const p=(d,t)=>`<path d="${d}" fill="${t}"/>`
    const fenetres=Array.from({length:n===4?4:6},(_,i)=>bloc(17+i*8.15,10.6,6.6,3,'#151f2c',.75)).join('')
    const roues=bloc(l-9,19,7,2.4,'#29313a',1.2)
    const vitre=bloc(6,10.65,2.3,3.8,'#122333',.5)
    let dessin
    if(motrice){
      dessin=p(`M1 17L4 13L16 8L20 5H${l-2}V19H5Q1 19 1 17Z`,fond)+
        p(`M19 5H${l-3}V7H16Z`,toit)+p('M13 9L18 6H21L20 9Z','#19212e')+
        p(`M25 14L27 10H${l-2}V14Z`,baie)+bloc(29,6,26,2,'#303a43')+
        (ancien?bloc(7,14, l-9,1.9,'#f8f3e7'):bloc(25,14,l-27,.8,'#f3f5f4'))+
        bloc(12,19,10,2.4,'#29313a',1.2)+roues
    }else{
      const acces=ancien?baie:n===4?'#dda729':n<=3?'#ae2132':'#219486'
      dessin=bloc(0,5,l-1,h-3,fond,1)+bloc(0,5,l-1,2,toit)+bloc(0,9,l-1,6,baie)+
        bloc(0,15,l-1,ancien?2.3:.7,'#f8f4ec')+bloc(3.9,8.75,6.6,6.5,acces)+vitre+fenetres+roues
    }
    const inverse=revers||!motrice&&n>=4
    return `<button data-caisse="${n}" style="flex:${lon} 1 0" title="${nom}" aria-label="${nom}">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 ${l} 24"><g transform="${inverse?'translate('+l+' 0) scale(-1 1)':''}">${dessin}</g></svg>
      <span>${motrice?revers?'M2':'M1':n===4?'Bar':n}</span></button>`
  }
  return Array.from({length:r.cars+2},(_,n)=>silhouette(n)).join('')
}

export async function explorer(root){
  const p=new URL(location.href).searchParams
  const collection=await fetch(new URL('./collection.json',import.meta.url)).then(r=>r.json())
  const id=anciennes.includes(p.get('modele'))?p.get('modele'):anciennes[0]
  let r=rameHistorique(id,collection)
  const {options,decor,...debut}=lectureInitiale(r,p)
  let {point,numero,cote,ouvert,cadre}=debut
  let v,avis,actualisation,compteur=0,enAttente=false,erreur=false,capture=false
  const $=s=>root.querySelector(s),tous=s=>[...root.querySelectorAll(s)]
  const commande=k=>$('[data-ph="'+k+'"]')
  const etat=(el,val)=>el.setAttribute('aria-pressed',String(val))
  const prefereCourt=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
  const inventaire=fetch(new URL('../historique/fichiers.json',import.meta.url))
    .then(rep=>rep.ok?rep.json():null).catch(()=>null)
  root.innerHTML=`
  <p class="ph-indep">Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.</p>
  <header class="ph-nav">
    <a class="ph-retour" title="Revenir aux sept étapes de la chronologie" aria-label="Revenir aux sept étapes de la chronologie">
      ${dessin('retour',18)}<span>La frise</span>
    </a>
    <div role="group" aria-label="Rames historiques" class="ph-selection">
      ${anciennes.map(id=>`<button data-ancien="${id}"><i></i><span>${nomRame[id]}</span></button>`).join('')}
    </div>
    <div class="ph-actions">
      ${icone('partager','Copier le lien de cette vue')}
      <button data-ph="fichiers" aria-label="Télécharger la rame" title="Télécharger la rame">${dessin('charge',18)}<span>Télécharger</span></button>
    </div>
  </header>
  <section class="ph-studio" aria-label="Vue en trois dimensions">
    <div id="ph-volume"></div>
    <div class="ph-attente" aria-hidden="true" hidden></div>
    <div class="ph-nom"><p></p><h1></h1><span></span></div>
    <a class="ph-entree" hidden>Entrer dans le bar ${dessin('suivant',16)}</a>
    <div class="ph-outils" role="group" aria-label="Caméra et éclairage">
      ${icone('plus','Zoom avant (+)')}${icone('moins','Zoom arrière (−)')}${icone('miroir','Voir l’autre côté (F)')}
      ${icone('lune','Éclairage de nuit (N)','soir')}${icone('rails','Afficher la voie (V)','voie')}
      ${icone('appareil','Enregistrer une image HD du cadrage actuel','photo')}
    </div>
    <div class="ph-indicateur" role="status" hidden></div>
    <div class="ph-sans" hidden>Vue 3D indisponible. Les tirages et les fichiers restent accessibles.
      <a>Ouvrir la fiche et les photos</a><button data-ph="reessayer">Réessayer</button></div>
    <p class="ph-avis" role="status" hidden></p>
  </section>
  <section class="ph-table" aria-label="Explorer la composition">
    <div class="ph-ligne">
      <div class="ph-angles" role="group" aria-label="Cadrages">
        <button data-ph="origine" title="Revenir à la motrice avant (R)" aria-label="Revenir à la motrice avant">${dessin('reset',18)}</button>
        <label><span></span><i>${dessin('bas',15)}</i>
          <select aria-label="Point de vue">${Object.entries(angles).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select>
        </label>
      </div>
      <div class="ph-centre" role="group" aria-label="Parcourir la rame">
        ${icone('precedent','Élément précédent','precedent',18)}
        <strong aria-live="polite"></strong>
        ${icone('suivant','Élément suivant','suivant',18)}
      </div>
      <div class="ph-details">
        <button data-ph="album" title="Voir les huit tirages en 4K" aria-label="Voir les huit tirages en 4K">${dessin('image',18)}<span>Tirages</span></button>
        <button data-ph="ouvrir" title="Ouvrir ou fermer les portes (P)">${dessin('portes',18)}<span></span></button>
      </div>
    </div>
    <div class="ph-composition" role="group" aria-label="Choisir la motrice ou une voiture"></div>
  </section>
  <dialog class="ph-fichiers" aria-labelledby="ph-titre-fichiers">
    ${icone('retirer','Fermer','fermer')}
    <small>Collection historique · TGV 3D</small>
    <h2 id="ph-titre-fichiers"></h2>
    <p class="ph-resume"></p>
    <div class="ph-liens"></div>
    <p>Les portes sont animées dans les trois formats. Les voies se téléchargent séparément.</p>
    <footer><a class="ph-sources" target="_blank" rel="noopener">Sources et restitution ↗</a>
      <a href="${github}" target="_blank" rel="noopener">GitHub ↗</a></footer>
  </dialog>`
  const boite=$('.ph-fichiers'),zone=$('#ph-volume')
  const reglerAdresse=(exact=false)=>{
    const u=new URL(location.href)
    const q=u.searchParams
    u.search='';u.hash='patrimoine'
    q.set('mode','historique');q.set('modele',r.id)
    if(decor!=='studio')q.set('decor',decor)
    if(point!=='depart')q.set('point',point)
    if(numero)q.set('voiture',numero)
    if(cote===-1)q.set('sens','droite')
    if(ouvert)q.set('portes','ouvertes')
    if(options.soir)q.set('ambiance','soir')
    if(options.voie)q.set('voie','1')
    if(options.catenaire)q.set('catenaire','1')
    if(!options.feux)q.set('feux','0')
    if(exact&&v?.pret&&v.vue.libre)q.set('cadre',v.vue.cadrageLibre())
    if(location.href!==u.href)history.replaceState(null,'',u)
  }
  function message(texte){
    clearTimeout(avis)
    const el=$('.ph-avis')
    el.textContent=texte;el.hidden=false
    avis=setTimeout(()=>{el.hidden=true},2750)
  }
  function choisir(){
    const a=etapes.find(e=>e.id===r.id)
    const epoque=r.id==='patrick'?'1981 – 1985':'1990'
    document.title=r.series+' · '+r.number+' · '+epoque+' · TGV 3D'
    root.dataset.rame=r.id
    $('.ph-sans a').href='histoire/'+(r.id==='patrick'?'patrick':'atlantique')+'/'
    root.classList.toggle('ph-soir',options.soir)
    $('.ph-retour').href=adresseStudio(new URL(location.pathname,location.href),{mode:'historique',id:r.id,monde:decor})
    for(const b of tous('[data-ancien]'))etat(b,b.dataset.ancien===r.id)
    $('.ph-nom p').textContent=r.series+' · N° '+r.number
    $('.ph-nom h1').textContent=a.nom
    $('.ph-nom span').textContent=epoque+'   ·   '+mesures(r.length)+'   ·   '+r.cars+' voitures'
    $('.ph-composition').innerHTML=serie(r)
    $('.ph-sources').href=github+'/blob/'+(revision||'main')+'/forge/HISTOIRE.md'
    $('#ph-titre-fichiers').textContent=a.nom+' · '+r.number
    $('.ph-resume').textContent=a.texte+' Maquette extérieure sans voie.'
    $('.ph-liens').innerHTML=Object.entries(formats).map(([ext,[titre,aide]])=>`
      <a href="${brut+trajet(r.id,ext)}" ${rel} data-format="${ext}">
        <div><b>${titre}</b><small>${aide}</small></div><span></span>${dessin('charge',19)}
      </a>`).join('')
    inventaire.then(table=>{
      for(const lien of tous('[data-format]')){
        const f=table?.[trajet(r.id,lien.dataset.format)]
        if(f)lien.querySelector('span').textContent=formatsMo(f.octets)
      }
    })
  }
  function actualiser(){
    const actif=!erreur&&!enAttente&&v?.pret
    const choix=$('.ph-angles select')
    choix.value=point;choix.disabled=!actif
    $('.ph-angles label span').textContent=angles[point]
    $('.ph-centre strong').textContent=point==='ensemble'?mesures(r.length):libelle(r,numero)
    const entree=$('.ph-entree')
    entree.hidden=!actif||numero!==4||!['voiture','porte'].includes(point)
    if(!entree.hidden)entree.href='histoire/'+(r.id==='patrick'?'patrick':'atlantique')+'/bar/'+(decor==='studio'?'':'?decor='+decor)
    for(const b of tous('[data-caisse]')){
      etat(b,point!=='ensemble'&&Number(b.dataset.caisse)===numero)
      b.disabled=!actif
    }
    for(const b of tous('.ph-outils button,.ph-ligne button:not([data-ph=album])')){
      b.disabled=!actif||b.dataset.ph==='photo'&&capture
    }
    commande('precedent').disabled=!actif||numero===0
    commande('suivant').disabled=!actif||bout(r,numero)
    etat(commande('ouvrir'),ouvert)
    commande('ouvrir').querySelector('span').textContent=ouvert?'Fermer':'Ouvrir'
    commande('ouvrir').setAttribute('aria-label',(ouvert?'Fermer':'Ouvrir')+' les portes')
    etat(commande('soir'),options.soir)
    etat(commande('voie'),options.voie)
    $('.ph-sans').hidden=!erreur
    $('.ph-attente').hidden=!enAttente&&!erreur
    zone.setAttribute('aria-busy',String(enAttente))
    $('.ph-indicateur').hidden=!enAttente||erreur
    if(enAttente)$('.ph-indicateur').textContent='Chargement de '+r.name+'…'
    zone.dataset.modele=actif?r.id:''
  }
  function retour(type,valeur){
    if(type==='attente')enAttente=valeur
    else if(type==='pret'){erreur=false;enAttente=false}
    else if(type==='indisponible'){
      erreur=true;enAttente=false
      if(valeur)console.warn('Lecture du modèle historique impossible',valeur)
    }else if(type==='manuel'){
      clearTimeout(actualisation)
      actualisation=setTimeout(()=>{
        if(!ouvert&&v?.pret)cote=v.vue.cote
        if(!enAttente)reglerAdresse(true)
      },400)
      return
    }else if(type==='viser'){
      point=valeur.point;numero=valeur.numero
      if(!ouvert)cote=v.vue.cote
      reglerAdresse(true)
    }else return
    actualiser()
  }
  async function charger(){
    const ticket=++compteur
    clearTimeout(actualisation)
    choisir()
    erreur=false;enAttente=true
    actualiser()
    try{
      const {Volume}=await import('./volume.mjs')
      if(ticket!==compteur)return
      if(!v)v=new Volume(zone,retour,ressource)
      const repli=cadre
      cadre=null
      await v.installer(r,'',[],options,{point,numero,cote,ajuster(){
        if(repli)v.vue.reprendre(repli)
        v.caler(ouvert?60:0,cote)
      }})
      if(ticket===compteur&&v.pret){reglerAdresse(true);actualiser()}
    }catch(err){
      if(ticket===compteur)retour('indisponible',err)
    }
  }
  function viser(depart,n,approche=false){
    if(!v?.pret)return
    clearTimeout(actualisation)
    if(!ouvert&&!v.vue.mouvement)cote=v.vue.cote
    const cible=cadrer(r,depart,n)
    point=cible.point;numero=cible.numero
    v.vue.aller(point,numero,cote,prefereCourt()?0:approche?820:685)
    v.demande()
    actualiser();reglerAdresse()
  }
  const aller=n=>viser(n>0&&n<=r.cars?point==='porte'?'porte':'voiture':'depart',n)
  async function action(k){
    if(k==='fichiers')return boite.showModal()
    if(k==='fermer')return boite.close()
    if(k==='reessayer')return charger()
    if(k==='album'){
      try{
        const {ouvrirAlbum}=await import('./album-historique.mjs')
        ouvrirAlbum(r)
      }catch{message('Tirages indisponibles pour le moment.')}
      return
    }
    if(k==='partager'){
      reglerAdresse(true)
      try{await navigator.clipboard.writeText(location.href);message('Lien de la vue copié.')}
      catch{message('Copiez le lien dans la barre d’adresse.')}
      return
    }
    if(!v?.pret||enAttente)return
    if(k==='origine'){
      cote=1;ouvert=false;v.caler(0,cote)
      v.vue.aller('depart',0,cote,0);viser('depart',0);return
    }
    if(k==='precedent'||k==='suivant')return aller(numero+(k==='precedent'?-1:1))
    if(k==='plus'||k==='moins')v.vue.zoomer(k==='plus'?1.32:1/1.32)
    else if(k==='miroir'){
      cote=(v.vue.mouvement?cote:v.vue.cote)*-1
      if(prefereCourt()||v.vue.mouvement)v.vue.aller(point,numero,cote,0)
      else v.vue.inverser()
      if(ouvert)v.ouvrir(true,cote,true)
    }else if(k==='ouvrir'){
      if(!ouvert&&!v.vue.mouvement)cote=v.vue.cote
      const approche=!ouvert&&point!=='porte'
      if(approche)viser('porte',numero||1,true)
      ouvert=!ouvert
      v.ouvrir(ouvert,cote,approche)
    }else if(k==='soir'||k==='voie'){
      options[k]=!options[k]
      root.classList.toggle('ph-soir',options.soir)
      actualiser()
      try{await v.regler(options)}catch{message('Cet accessoire n’a pas pu être chargé.')}
    }else if(k==='photo'){
      if(capture)return
      capture=true;actualiser()
      try{
        const {b,w,h}=await v.photographier()
        const a=document.createElement('a')
        a.href=URL.createObjectURL(b);a.download='TGV-'+r.id+'-'+point+'-'+numero+'.jpg'
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
        message('Image enregistrée · '+w+' × '+h+' px')
      }catch{message('La prise de vue a échoué.')}
      finally{capture=false;actualiser()}
      return
    }
    v.demande()
    actualiser();reglerAdresse(!v.vue.mouvement)
  }
  // Le premier déplacement peut précéder le dernier de plusieurs secondes.
  // Une fois le geste terminé, enregistrer l’angle exact, y compris au tactile.
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    zone.addEventListener(type,()=>{
      if(v?.pret&&v.vue.libre)retour('manuel')
    })
  }
  root.addEventListener('click',e=>{
    if(e.target===boite){
      const a=boite.getBoundingClientRect()
      if(e.clientX<a.left||e.clientX>a.right||e.clientY<a.top||e.clientY>a.bottom)boite.close()
    }
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    if(b.dataset.ancien&&b.dataset.ancien!==r.id){
      const fin=bout(r,numero)
      r=rameHistorique(b.dataset.ancien,collection)
      numero=fin?r.cars+1:Math.min(r.cars,numero)
      reglerAdresse();charger()
    }else if(b.dataset.caisse!==undefined)aller(+b.dataset.caisse)
    else if(b.dataset.ph)action(b.dataset.ph)
  })
  $('.ph-angles select').addEventListener('change',e=>viser(e.target.value,numero))
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.defaultPrevented||document.querySelector('dialog[open]')||
       ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)||!v?.pret)return
    const k=e.key.toLowerCase()
    const fleche={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,1],arrowdown:[0,-1]}
    if(fleche[k]){
      e.preventDefault();v.vue.fleche(...fleche[k]);v.demande();retour('manuel')
    }else{
      const cmd={p:'ouvrir',f:'miroir',n:'soir',v:'voie',r:'origine','+':'plus','=':'plus','-':'moins'}[k]
      if(cmd){e.preventDefault();action(cmd)}
    }
  })
  await charger()
}
