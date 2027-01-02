import {dessin,orner} from './icones.mjs'
import {profil} from './silhouettes.mjs'
import {commandeAllee} from './allee.mjs'
import {etudeAProximite,documentsDeBord} from './reperes-bord.mjs'
import {depuisTirage,tirageProche} from './correspondances.mjs'

const $=s=>document.querySelector(s)
const $$=s=>Array.from(document.querySelectorAll(s))
const $a=action=>$('[data-action="'+action+'"]')
const pages={volume:'Vue 3D',photos:'Photothèque',film:'Le film',fichiers:'Fichiers'}
const nomPage=()=>Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'volume'
const lire=async nom=>(await fetch(new URL(nom+'.json',import.meta.url))).json()
const [catalogue,vues]=await Promise.all([lire('collection'),lire('objectifs')])
const rames=Object.values(catalogue)
let rame=rames[0]
const noms={poste:'Cabine de conduite','salon-1':'Première classe','salon-2':'Seconde classe',
  'salon-bas-1':'Première · salle basse','salon-bas-2':'Seconde · salle basse',
  bar:'Voiture-bar','fauteuil-1':'Siège de première','fauteuil-2':'Siège de seconde'}
function nomEspace(cle){
  if(cle==='bar'&&rame.id==='m')return 'Le Bistro'
  if(rame.decks===2&&cle.startsWith('salon-')&&!cle.includes('bas'))return (cle.endsWith('1')?'Première':'Seconde')+' · salle haute'
  return noms[cle]
}
function disponibles(){
  return ['poste','salon-1','salon-bas-1','salon-2','salon-bas-2','bar','fauteuil-1','fauteuil-2'].filter(cle=>vues[rame.id+'-'+cle])
}
let espace='',position=0,vue=0,point='depart',cote=1,ouvert=false
// Le film source des portes est cadencé à 25 images/s. Le lien garde
// le numéro de l'image arrêtée pour le restituer sans arrondi temporel.
let cadreRecu=null,arret=null,sensLecture=1,anime=false
const options={soir:false,voie:false,catenaire:false,feux:true}
const taille=n=>n.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:3})
const boutons=$('#rames'),plateau=$('#plateau')
const attente=$('#chargement')
let volume,page,nettoyage,horloge,auto=false,revision=0,annonce,survol=false
let description='',sequence=0,attenteTexte,attenteApercu
const allee=commandeAllee($('#allee'),()=>{
  if(page!=='volume'||auto||vue!==0||!espace.startsWith('salon-'))return
  if(volume?.pret&&volume.actif&&!volume.perdu&&volume.identifiant===rame.id+'-'+espace)return volume
},()=>adresse(true),refermer)
const etat=(el,b)=>el.setAttribute('aria-pressed',String(b))
const cacher=(el,b)=>el.hidden=Boolean(b)
function annoncer(texte){
  const n=$('#message')
  n.textContent=texte;n.hidden=false
  clearTimeout(annonce);annonce=setTimeout(()=>n.hidden=true,3200)
}
function defiler(item,nav){
  if(!item||!nav)return
  const marge=11
  const r=item.getBoundingClientRect(),q=nav.getBoundingClientRect()
  if(r.left<q.left+marge||r.right>q.right-marge){
    nav.scrollLeft+=r.left+r.width*.5-q.left-q.width*.5
  }
}
// Conserver la vue sélectionnée dans la zone lisible, y compris après
// une rotation de l'écran ou un changement de famille à l'étage inférieur.
const ligneVues=$('#vues'),cadres=ligneVues.parentElement
function presenterVues(){
  if(!espace||!cadres.clientWidth||!ligneVues.children[vue])return
  const marge=parseFloat(getComputedStyle(ligneVues).columnGap)||0
  const entrees=Array.from(ligneVues.children)
  const largeur=entrees.reduce((s,n)=>s+n.getBoundingClientRect().width,0)+marge*(entrees.length-1)
  const etroit=largeur+32>cadres.clientWidth
  cadres.classList.toggle('etroit',etroit)
  for(const b of cadres.querySelectorAll('[data-angle]'))b.hidden=!etroit
  defiler(entrees[vue],ligneVues)
}
new ResizeObserver(presenterVues).observe(cadres)
document.fonts.ready.then(presenterVues)
function angleSuivant(indice,clavier=false){
  if(!espace||!ligneVues.childElementCount)return
  arreter()
  const n=ligneVues.childElementCount
  vue=(indice+n)%n
  changerVue(0)
  if(clavier)ligneVues.children[vue].focus({preventScroll:true})
}
function adresse(fidele=false){
  const url=new URL(location.href)
  const p=url.searchParams
  for(const k of ['rame','espace','vue','voiture','point','sens','portes','ambiance','voie','catenaire','feux','photo','etude','cadre'])p.delete(k)
  p.set('rame',rame.id)
  if(page==='volume'){
    if(espace){p.set('espace',espace);if(vue)p.set('vue',vue)}
    if(position)p.set('voiture',position)
    if(point!=='depart')p.set('point',point)
    if(cote<0)p.set('sens','droit')
    if(arret!==null)p.set('portes',String(arret))
    else if(ouvert)p.set('portes','ouvertes')
    if(options.soir)p.set('ambiance','nuit')
    if(options.voie)p.set('voie','1')
    if(options.catenaire)p.set('catenaire','1')
    if(!options.feux)p.set('feux','0')
    if(fidele&&volume?.pret&&volume.vue.libre)p.set('cadre',volume.vue.cadrageLibre())
  }
  if(page==='fichiers'&&position)p.set('voiture',position)
  url.hash=page
  history.replaceState(null,'',url)
}
function initRames() {
  // Les raccourcis vers les fiches restent disponibles dans l’aide de la vue 3D.
  for(const fiche of boutons.querySelectorAll('a'))$('#aide-fiches').append(fiche)
  boutons.innerHTML=rames.map(({id,name,number})=>`<button type="button" data-rame="${id}" aria-pressed="false">
    <img alt="" src="planches/${id}-studio-fond-motrice-mini.webp">
    <span><strong>${name}</strong><small>Rame ${number}</small></span></button>`).join('')
}
function composer(focus=false){
  const n=point==='ensemble'?-1:position
  const h=$('#plan')
  if(h.dataset.train===rame.id&&h.dataset.n===String(n))return
  h.dataset.train=rame.id;h.dataset.n=n
  h.innerHTML=profil(rame,n)
  if(focus)h.querySelector('[data-position="'+n+'"]')?.focus({preventScroll:true})
}
function miseEnPage(){
  document.body.dataset.page=page
  document.title=page==='volume'&&rame.id==='m'&&!espace?'TGV 3D · Explorez cinq rames, du TGV Atlantique au TGV M':'TGV 3D · '+(page==='volume'?rame.name:pages[page])
  for(const rubrique of Object.keys(pages)) {
    cacher($('#'+rubrique),rubrique!==page)
    const lien=$('#navigation a[href="#'+rubrique+'"]')
    if(page===rubrique)lien.setAttribute('aria-current','page')
    else lien.removeAttribute('aria-current')
  }
  $('#visite').hidden=page==='film'||page==='volume'&&!$('#repli').hidden
  $('#plein').hidden=!document.fullscreenEnabled
}
function nomPoint(){
  if(espace)return vues[rame.id+'-'+espace][vue].nom
  const ca=rame.caisses[position-1]
  if(point==='ensemble')return 'Rame entière · '+taille(rame.length)+' m'
  if(point==='raccord')return 'Raccord de la motrice'
  if(point==='nez')return 'Le nez'
  if(point==='toit')return 'Le pantographe'
  if(point==='roues')return 'Le bogie moteur'
  if(ca){
    const mixte=position===1&&rame.decks===1||position===3&&['m','oceane'].includes(rame.id)
    const type=mixte?'Première et Seconde':position===4?(rame.id==='m'?'Bistro':'Bar'):position<=3?'Première':'Seconde'
    return 'Voiture '+String(position).padStart(2,'0')+' · '+type
  }
  return position?'Motrice arrière':auto?'Motrice de tête':''
}
function effacerApercu(){
  clearTimeout(attenteApercu)
  plateau.classList.remove('apercu')
}
function etiquettes(){
  effacerApercu()
  allee.actualiser()
  $('#course').hidden=!!espace||point!=='porte'||auto
  const act=$('#visite')
  etat(act,auto)
  const aBord=page==='volume'&&espace
  act.title=auto?'Arrêter la visite':aBord?'Parcourir les cadrages de cet espace · '+nomEspace(espace):
    'Visiter automatiquement les cinq rames'
  act.setAttribute('aria-label',act.title)
  act.innerHTML=dessin(auto?'pause':'lecture',16)+'<span>'+(auto?'Arrêter':'Visite auto')+'</span>'
  document.body.classList.toggle('avec-fils',!espace&&options.catenaire)
  document.body.classList.toggle('ensemble',!espace&&point==='ensemble')
  document.body.classList.toggle('a-bord',!!espace)
  document.body.classList.toggle('nuit',options.soir)
  document.body.classList.toggle('lumineux',!options.soir&&!espace.startsWith('fauteuil'))
  $('#serie').textContent=espace?rame.name:rame.series
  $('#numero').textContent='Rame '+rame.number
  $('#titre').textContent=espace?nomEspace(espace):rame.name
  const comparaison=etudeAProximite(rame.id,espace,vue)
  const documents=$('#documents'),lien=documentsDeBord(rame,espace)
  $a('comparer').hidden=!comparaison
  documents.hidden=!!comparaison||!lien
  if(!documents.hidden){
    documents.href=lien
    documents.setAttribute('aria-label','Références pour '+nomEspace(espace)+' · '+rame.name+' sur GitHub (nouvel onglet)')
  }
  $('#mesures').textContent=[taille(rame.length)+' m',rame.cars+' voitures',rame.decks===1?'1 niveau':'2 niveaux'].join('   ·   ')
  const nav=$('#espaces')
  if(nav.dataset.id!==rame.id||nav.dataset.choix!==espace){
    nav.dataset.id=rame.id;nav.dataset.choix=espace
    nav.innerHTML=disponibles().map(cle=>`<button data-espace="${cle}" aria-current="${espace===cle}">${nomEspace(cle)}${espace===cle?dessin('ok',17):''}</button>`).join('')+
      (espace?'<'+'button data-espace="">'+dessin('retour',17)+'Revenir à quai</button>':'')
  }
  $a('bord').querySelector('span').textContent=espace?'Espaces':'À bord'
  const noter=(action,texte,oui,icone)=>{
    const b=$a(action)
    b.title=texte;b.setAttribute('aria-label',texte);b.querySelector('span').textContent=texte
    etat(b,oui)
    if(icone)b.querySelector('i').innerHTML=dessin(icone)
  }
  noter('ensemble',point==='ensemble'?'La motrice':'Vue entière',point==='ensemble',point==='ensemble'?'retour':'profil')
  noter('lumiere',options.soir?'Jour':'Nuit',options.soir,options.soir?'soleil':'lune')
  noter('portes',ouvert?'Fermer les portes':'Ouvrir les portes',ouvert)
  for(const k of ['voie','catenaire','feux'])$('#'+k).checked=!!options[k]
  const ctx=$('.contexte'),titre=nomPoint()
  const ref=titre+(espace?'@':'')+(auto?'*':'')
  if(ref!==description){
    description=ref
    ctx.hidden=!titre
    ctx.innerHTML=!titre?'':espace||auto?titre:
      '<button data-action="avant" aria-label="Véhicule précédent">'+dessin('precedent',17)+'</button><span>'+titre.replace(/ · .+$/,'<span class="complement">$&</span>')+'</span><button data-action="apres" aria-label="Véhicule suivant">'+dessin('suivant',17)+'</button>'
  }
  if(!espace)composer()
  if(espace){
    const h=$('#vues'),k=rame.id+'-'+espace
    if(h.dataset.k!==k){
      h.dataset.k=k
      h.innerHTML=vues[k].map((v,i)=>`<button data-vue="${i}">${v.nom}</button>`).join('')
    }
    for(const n of h.children)etat(n,+n.dataset.vue===vue)
    presenterVues()
  }
  for(const b of boutons.children)etat(b,b.dataset.rame===rame.id)
  defiler(boutons.querySelector('[aria-pressed=true]'),boutons)
}
function actualiserCourse({t,anime:lecture}){
  anime=lecture
  const n=Math.round(t*25)
  const entree=$('#instant')
  const s=(n/25).toFixed(2).replace('.',',')+' s'
  if(entree.dataset.image!==String(n)){
    entree.dataset.image=String(n)
    entree.value=String(n)
    entree.style.setProperty('--avance',n/60*100+'%')
    entree.setAttribute('aria-valuetext',s+' sur 2,40 s')
    $('#compteur').textContent=s
  }
  const b=$a('animer')
  const titre=anime?'Suspendre':n===60?'Lire la fermeture':n===0?'Lire l’ouverture':'Reprendre'
  if(titre!==b.title){
    b.title=titre;b.setAttribute('aria-label',titre)
    b.querySelector('i').innerHTML=dessin(anime?'pause':'lecture',16)
  }
}
function retour(type,valeur){
  if(type==='allee')return allee.actualiser(valeur)
  if(type==='course')return actualiserCourse(valeur)
  if(type==='manuel'){arreter();refermer();return}
  if(type==='viser'){
    point=valeur.point;position=valeur.numero
    if(!ouvert)cote=volume.vue.cote
    etiquettes();adresse(true)
    return
  }
  if(type==='attente'){
    effacerApercu()
    // La photo mobile représente uniquement la vue de départ du M.
    if(valeur&&rame.id==='m'&&!espace&&!position&&point==='depart'&&cote===1&&!cadreRecu&&
       !ouvert&&!options.soir&&!options.voie&&!options.catenaire&&options.feux&&!auto){
      attenteApercu=setTimeout(()=>plateau.classList.add('apercu'),650)
    }
    clearTimeout(attenteTexte)
    if(valeur)attenteTexte=setTimeout(()=>attente.hidden=false,120)
    else attente.hidden=true
  }
  if(type==='indisponible'||type==='retabli'||type==='pret'){
    const echec=type==='indisponible'
    if(valeur&&echec) console.warn(String(valeur))
    const panneau=$('#repli')
    if(echec){
      arreter()
      refermer()
      effacerApercu()
      clearTimeout(attenteTexte)
      attente.hidden=true
      const photo=tirageProche(rame,espace,vue,options.soir)
      const image=panneau.querySelector('img')
      image.hidden=false
      image.onerror=()=>{image.hidden=true}
      image.alt=photo?rame.name+' · '+photo.titre+' · '+(options.soir?'Soir':'Jour'):''
      image.src='planches/'+(photo?photo.file+'-mini':rame.id+'-studio-fond-motrice'+(innerWidth<700?'-tel':''))+'.webp'
      panneau.querySelector('p').textContent=photo?'Aperçu fixe · 3D indisponible':'La 3D est indisponible sur cet appareil.'
      $a('photos').textContent=photo?'Voir en HD':'Voir les photos'
      if(photo)$('#titre').textContent=photo.titre
    }else{
      plateau.dataset.modele=valeur
      if(!panneau.hidden)$('#titre').textContent=espace?nomEspace(espace):rame.name
    }
    document.body.classList.toggle('indisponible',echec)
    panneau.hidden=!echec
    if(page==='volume')$('#visite').hidden=echec
    allee.actualiser()
  }
}
function refermer(){
  for(const m of $$('.menu:not([hidden])')){
    const retourne=m.contains(document.activeElement)
    m.hidden=true
    const bouton=$('[aria-controls="'+m.id+'"]')
    bouton.setAttribute('aria-expanded','false')
    if(retourne)bouton.focus({preventScroll:true})
  }
}
function changerVue(duree=780) {
  etiquettes();adresse()
  if(volume?.pret)volume.vue.aller(espace?'siege':point,espace?vue:position,cote,duree)
  allee.actualiser()
}
async function afficherModele(){
  etiquettes();miseEnPage()
  const demande=++revision
  try{
    if(!volume){
      const {Volume}=await import('./volume.mjs')
      if(revision!==demande||page!=='volume')return
      volume=new Volume(plateau,retour)
    }
    volume.afficher(true)
    const id=rame.id+(espace?'-'+espace:'')
    const angle={point:espace?'siege':point,numero:espace?vue:position,cote}
    // La sélection peut encore changer pendant la lecture du modèle.
    angle.ajuster=()=>{
      const cible=espace?'siege':point,n=espace?vue:position
      if(angle.point!==cible||angle.numero!==n||angle.cote!==cote)volume.vue.aller(cible,n,cote,0)
      else if(cadreRecu)volume.vue.reprendre(cadreRecu)
      cadreRecu=null
      if(!espace)volume.caler(arret??(ouvert?60:0),cote)
    }
    if(volume.identifiant!==id||!volume.pret) {
      delete plateau.dataset.modele
      await volume.installer(rame,espace,vues[id]||[],options,angle)
    }else{
      volume.vue.aller(angle.point,angle.numero,cote,0)
      angle.ajuster()
      allee.actualiser()
      await volume.regler(options)
    }
  }catch(e){retour('indisponible',e)}
}
function basculer(nav){
  const cible=$('#'+nav)
  const ouvrir=cible.hidden
  refermer()
  if(ouvrir){
    cible.hidden=false
    $('[aria-controls="'+nav+'"]').setAttribute('aria-expanded','true')
  }
}
function arreter(conserverAdresse=false){
  if(!auto)return
  clearTimeout(horloge);sequence++;auto=false
  if(page==='volume'&&espace&&volume?.pret){
    volume.vue.figerDetail()
    if(!conserverAdresse)adresse(true)
  }
  etiquettes()
}
function adapterRame(prochain,conserver=true){
  const arriere=position===rame.cars+1
  rame=prochain
  if(!disponibles().includes(espace))espace=espace.replace('salon-bas-','salon-')
  if(!disponibles().includes(espace))espace=''
  vue=espace?Math.min(vue,vues[rame.id+'-'+espace].length-1):0
  position=arriere?rame.cars+1:Math.min(position,rame.cars)
  if(!conserver||point==='porte'&&!rame.caisses[position-1]?.porte){
    // La voiture-bar d'un Duplex peut ne pas avoir de porte à quai.
    // Dans ce cas seul le point de retour change, la visite à bord continue.
    position=0;point='depart';ouvert=false;arret=null
    if(!conserver){espace='';vue=0}
  }
}
function choisir(id,conserver=true){
  const prochain=rames.find(r=>r.id===id)
  if(!prochain)return
  adapterRame(prochain,conserver)
  adresse()
  return ouvrirPage()
}
function selection(n,clavier=false) {
  arreter()
  cote=volume?.vue.cote||cote
  position=(n+rame.cars+2)%(rame.cars+2)
  point=rame.caisses[position-1]?(ouvert&&rame.caisses[position-1].porte?'porte':'voiture'):'depart'
  if(clavier)composer(true)
  changerVue()
  if(ouvert&&volume?.pret)retablirPortes()
}
function porteProche(){
  const depart=position===rame.cars+1?rame.cars:position||1
  const portes=rame.caisses.filter(c=>c.porte)
  return portes.sort((a,b)=>Math.abs(a.n-depart)-Math.abs(b.n-depart))[0].n
}
function retablirPortes(){
  if(arret!==null)volume.caler(arret,cote)
  else {
    sensLecture=ouvert?1:-1
    volume.ouvrir(ouvert,cote)
  }
}
function manoeuvrer(ouvrir=!ouvert){
  if(!volume?.pret||espace)return
  const approche=ouvrir&&point!=='porte'
  cote=volume.vue.cote;ouvert=ouvrir;arret=null;sensLecture=ouvrir?1:-1
  if(approche){
    position=porteProche();point='porte'
    changerVue(565)
  }else{etiquettes();adresse(true)}
  volume.ouvrir(ouvert,cote,approche)
}
function caler(n,face){
  if(!volume?.pret||espace||point!=='porte')return
  arreter()
  // En pause, garder le côté encore en course même si la caméra a déjà tourné.
  cote=face??volume.vue.cote
  arret=n>0&&n<60?n:null
  ouvert=n>0
  if(n===0||n===60)sensLecture=n===0?1:-1
  volume.caler(n,cote)
  // Le curseur reste dans le DOM pendant tout le geste et au clavier.
  const b=$a('portes'),texte=ouvert?'Fermer les portes':'Ouvrir les portes'
  b.title=texte;b.setAttribute('aria-label',texte);b.querySelector('span').textContent=texte
  etat(b,ouvert);adresse(true)
}
function decrireDetail(v){
  if(!volume?.pret||espace||!v)return
  arreter();refermer()
  cote=volume.vue.cote
  position=v==='porte'?porteProche():position>rame.cars/2?rame.cars+1:0
  point=v;changerVue()
  if(ouvert)retablirPortes()
}
$('#detail').addEventListener('change',e=>{
  const valeur=e.target.value
  e.target.value=''
  decrireDetail(valeur)
})
$('#instant').addEventListener('input',e=>caler(Number(e.target.value)))
function reglages(){
  etiquettes();adresse(true)
  volume?.regler(options).catch(()=>annoncer('Chargement du décor impossible.'))
}
function ouvrir3d(image){
  const enSalle=image.cle.startsWith('bord-')
  const cible=image.cle.replace(/^bord-/,'')
  ;[espace,vue]=enSalle?depuisTirage(rame,image.cle)||['salon-1',0]:['',0]
  point=({face:'nez',feux:'nez',cabine:'nez',bogie:'roues',captage:'toit',voitures:'voiture',
    baies:'voiture',porte:'porte',articulation:'raccord',parebrise:'nez',toiture:'toit',
    retour:'depart',arriere:'nez',profil:'ensemble'})[image.cle]||'depart'
  position=['retour','arriere'].includes(cible)?rame.cars+1:['voiture','porte'].includes(point)?1:0
  options.soir=image.amb==='soir'
  ouvert=false;arret=null;cote=1;aller('volume')
}
function aller(rubrique,photo=null) {
  if(page!==rubrique){
    if(page==='volume'&&volume?.pret&&volume.vue.libre)adresse(true)
    history.pushState(null,'','#'+rubrique);page=rubrique
  }
  adresse()
  if(rubrique==='photos'&&photo){
    const url=new URL(location.href)
    url.searchParams.set('photo',photo.file)
    history.replaceState(null,'',url)
  }
  return ouvrirPage()
}
async function ouvrirPage(){
  const demandee=++revision
  nettoyage?.();nettoyage=null;refermer()
  page=nomPage()
  miseEnPage()
  window.scrollTo(0,0)
  if(page==='volume')return afficherModele()
  volume?.afficher(false)
  const modules={photos:['photos','phototheque'],film:['fichiers','film'],fichiers:['fichiers','fichiers']}
  const [nom,appel]=modules[page]
  const mod=await import('./'+nom+'.mjs')
  if(demandee!==revision)return
  // Conserver la caisse choisie entre le modèle et sa fiche. Le retour
  // navigateur rétablit séparément le cadrage d'origine du volume.
  function choisirPiece(i){
    if(i===position&&!espace)return
    position=i
    point=rame.caisses[i-1]?'voiture':'depart'
    ouvert=false;arret=null;espace='';vue=0
    adresse()
  }
  nettoyage=mod[appel]({rame,rames,choisir,annoncer,ouvrir3d,position,choisirPiece})
}

// À bord, une sélection est déjà faite. Partir du regard actuel puis
// parcourir les autres cadrages de cette maquette, sans recharger un GLB.
function visiterEspace(){
  if(!volume?.pret)return
  const n=ligneVues.childElementCount
  if(!n)return
  const lancement=++sequence,depart=vue
  let i=0
  auto=true
  etiquettes()
  const plan=()=>{
    if(!auto||sequence!==lancement)return
    if(i===n||!volume.pret||document.hidden){arreter();return}
    if(i){vue=(depart+i)%n;changerVue(0)}
    volume.vue.detail(3650)
    i++
    horloge=setTimeout(plan,3970)
  }
  plan()
}
async function visiteGuidee(){
  if(page==='volume'&&espace)return visiterEspace()
  arreter();auto=true
  let i=0
  const lancement=++sequence
  espace='';position=0;vue=0;point='depart';ouvert=false;arret=null;cote=1
  const courant=()=>auto&&page==='volume'&&sequence===lancement
  const etape=async()=>{
    if(!courant())return
    if(i===7*rames.length){arreter();return}
    const n=i++%7
    let duree=3900
    if(n===0){
      if(i>1){
        const index=(rames.indexOf(rame)+1)%rames.length
        position=0;point='depart';espace='';vue=0;cote=1;ouvert=false;arret=null
        await choisir(rames[index].id,false)
      }
    }else if(n===1){point='nez';changerVue(1650)}
    else if(n===2){point='raccord';changerVue(1750)}
    else if(n===3){manoeuvrer();duree=5250}
    else if(n===4){manoeuvrer();duree=2800}
    else if(n===5){vue=0;espace='salon-1';adresse();await afficherModele()}
    else {espace='';vue=0;position=rame.cars+1;point='depart';adresse();await afficherModele()}
    if(courant())horloge=setTimeout(etape,duree)
  }
  await aller('volume')
  if(!courant())return
  if(!volume?.pret){arreter();return}
  etape()
}
async function commande(action){
  allee.arreter()
  if(action!=='visite')arreter()
  if(!['options','bord'].includes(action))refermer()
  if(action==='quai'){espace='';vue=0;adresse();await afficherModele();$a('bord').focus({preventScroll:true});return}
  if(action==='bord')return basculer('espaces')
  if(action==='comparer'){
    const demande=revision,cle=etudeAProximite(rame.id,espace,vue)
    if(!cle||document.querySelector('dialog[open]'))return
    try{
      const {comparerSurPlace}=await import('./etudes.mjs')
      if(demande!==revision||page!=='volume'||cle!==etudeAProximite(rame.id,espace,vue)||$('dialog[open]'))return
      nettoyage=comparerSurPlace(rame,cle,annoncer,()=>{nettoyage=null})
    }catch{annoncer('La comparaison est indisponible.')}
    return
  }
  if(action==='options')return basculer('options')
  if(action==='visite')return auto?arreter():visiteGuidee()
  if(action==='plein'){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{annoncer('Plein écran indisponible.')}
    return
  }
  if(action==='recharger'){location.reload();return}
  if(action==='photos')return aller('photos',tirageProche(rame,espace,vue,options.soir))
  if(action==='profil'){
    const demande=revision
    const {observerProfil}=await import('./profil.mjs')
    if(demande===revision)observerProfil(rames,rame,page==='volume'?(point==='ensemble'?-1:position):0)
    return
  }
  if(action==='aide')return $('#notice').showModal()
  if(action==='fermer')return $('#notice').close()
  if(action==='partager'){
    adresse(true)
    try{await navigator.clipboard.writeText(location.href);annoncer('Lien de la vue copié.')}
    catch{annoncer('Copiez le lien dans la barre d’adresse.')}
    return
  }
  if(!volume?.pret)return
  const c=volume.vue
  if(action==='photo'){
    const b=$a('photo')
    if(b.disabled)return
    b.disabled=true
    try{
      const {b:blob,w,h}=await volume.photographier()
      const lien=document.createElement('a')
      lien.download=`${rame.name}-${rame.number}-${espace||point}-${options.soir?'nuit':'jour'}.jpg`
      lien.href=URL.createObjectURL(blob)
      lien.click()
      setTimeout(()=>URL.revokeObjectURL(lien.href),20000)
      annoncer('Vue enregistrée · '+w+' × '+h+' px')
    }catch{annoncer('La capture a échoué. Réessayez en réduisant la fenêtre.')}
    finally{b.disabled=false}
  }
  if(action==='plus'||action==='moins')c.zoomer(action==='plus'?1.32:1/1.32)
  else if(action==='miroir'){
    cote=-c.cote;c.inverser()
    if(ouvert)retablirPortes()
    adresse()
  }
  else if(action==='reset'){
    if(!espace){position=0;point='depart';cote=1;ouvert=false;arret=null;volume.ouvrir(false)}
    changerVue()
  }
  else if(action==='ensemble'){
    point=point==='ensemble'?'depart':'ensemble'
    position=0;changerVue(0)
  }
  else if(action==='avant'||action==='apres')selection(position+(action==='avant'?-1:1))
  else if(action==='lumiere'){options.soir=!options.soir;reglages()}
  else if(action==='portes')manoeuvrer()
  else if(action==='animer'){
    if(anime)caler(Number($('#instant').value),volume.coteActif)
    else manoeuvrer(arret===null?!ouvert:sensLecture>0)
  }
}
function entree(e){
  if(e.ctrlKey||e.metaKey||e.altKey||page!=='volume'||document.querySelector('dialog[open]'))return
  if(e.key.toLowerCase()==='l'&&!espace&&!e.target.matches('input,select')){e.preventDefault();commande('profil');return}
  if(espace&&e.target.closest('#vues')&&['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
    e.preventDefault()
    const i=+e.target.dataset.vue
    angleSuivant(e.key==='Home'?0:e.key==='End'?-1:i+(e.key==='ArrowRight'?1:-1),true)
    return
  }
  const vehicule=e.target.closest('[data-position]')
  if(vehicule&&['Enter',' '].includes(e.key)){e.preventDefault();selection(+vehicule.dataset.position,true);return}
  if(e.key==='Escape'){
    if($('.menu:not([hidden])'))refermer()
    else if(auto)arreter()
    else if(allee.arreter())return
    else if(espace){espace='';adresse();afficherModele()}
    else commande('reset')
    return
  }
  if(!volume?.pret||e.target.matches('input,select')||$('.menu:not([hidden])'))return
  const codes={p:'portes',r:'reset','+':'plus','=':'plus','-':'moins',n:'lumiere'}
  const cmd=codes[e.key.toLowerCase()]
  if(cmd&&!(espace&&cmd==='portes')){e.preventDefault();commande(cmd);return}
  if(e.key.startsWith('Arrow')){
    const x=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),y=(e.key==='ArrowUp')-(e.key==='ArrowDown')
    allee.arreter();arreter();e.preventDefault()
    if(vehicule&&x)selection(+vehicule.dataset.position+x,true)
    else volume.vue.fleche(x,y)
  }
}
function cliquer(e){
  if(!e.target.closest('#allee,#plateau'))allee.arreter()
  const element=e.target.closest('button,a,[data-position]')
  if(!e.target.closest('.ancre'))refermer()
  if(!element)return
  if(element.classList.contains('acces')){e.preventDefault();$('#contenu').focus();return}
  if(element.closest('#navigation')||element.classList.contains('marque')){
    if(e.metaKey||e.ctrlKey||e.shiftKey)return
    e.preventDefault();arreter()
    const cible=element.hash.slice(1)
    if(page!==cible)aller(cible)
    else if(page==='volume')commande(espace?'quai':'reset')
    return
  }
  const {rame:id,position:n,espace:lieu,vue:index,action}=element.dataset
  if(element.closest('#rames')){arreter();choisir(id);return}
  if(element.closest('#plan')){selection(+n);return}
  if(element.id==='plein'||element.id==='visite')return commande(element.id)
  if(element.dataset.angle!==undefined){angleSuivant(vue+Number(element.dataset.angle));return}
  if(index!==undefined&&element.closest('#vues')){angleSuivant(+index);return}
  if(element.closest('#espaces')&&lieu!==undefined){
    arreter();refermer()
    espace=lieu;vue=lieu==='poste'?1:0;adresse();afficherModele();return
  }
  if(action&&(element.closest('#volume,#notice')||action==='profil'))commande(action)
}
for(const k of ['voie','catenaire','feux'])$('#'+k).addEventListener('change',e=>{
  arreter();options[k]=e.target.checked;reglages()
})
document.addEventListener('fullscreenchange',()=>{
  const actif=!!document.fullscreenElement
  $('#plein').innerHTML=dessin(actif?'reduire':'plein')
  $('#plein').setAttribute('aria-label',actif?'Quitter le plein écran':'Plein écran')
})
document.addEventListener('keydown',entree)
document.addEventListener('click',cliquer)
function historique(){
  allee.arreter(false)
  arreter(true)
  const p=new URL(location.href).searchParams
  const photo=nomPage()==='photos'?p.get('photo'):null
  const prochain=(photo?rames.find(r=>r.images.some(i=>i.file===photo)):null)||rames.find(r=>r.id===p.get('rame'))||rame
  cadreRecu=nomPage()==='volume'?p.get('cadre'):null
  if(nomPage()==='volume'){
    rame=prochain
    const n=(k,max)=>Math.max(0,Math.min(max,parseInt(p.get(k),10)||0))
    espace=disponibles().includes(p.get('espace'))?p.get('espace'):''
    position=n('voiture',rame.cars+1)
    vue=n('vue',(vues[rame.id+'-'+espace]?.length||1)-1)
    point=['ensemble','voiture','porte','nez','raccord','roues','toit'].includes(p.get('point'))?p.get('point'):'depart'
    if(['voiture','porte'].includes(point)&&!rame.caisses[position-1])position=1
    if(point==='porte'&&!rame.caisses[position-1].porte)point='voiture'
    cote=p.get('sens')==='droit'?-1:1
    const t=Number(p.get('portes'))
    arret=Number.isInteger(t)&&t>0&&t<60?t:null
    ouvert=p.get('portes')==='ouvertes'||t===60||arret!==null
    sensLecture=1
    Object.assign(options,{soir:p.get('ambiance')==='nuit',voie:p.has('voie'),catenaire:p.has('catenaire'),feux:p.get('feux')!=='0'})
  }else{
    if(prochain!==rame)adapterRame(prochain)
    if(nomPage()==='fichiers'){
      const id=Number(p.get('voiture'))
      const i=Number.isInteger(id)&&id>=0&&id<=rame.cars+1?id:0
      if(i!==position){
        position=i;point=rame.caisses[i-1]?'voiture':'depart'
        ouvert=false;arret=null;espace='';vue=0
      }
    }
  }
  ouvrirPage()
}
window.addEventListener('popstate',historique)
orner()
initRames()
historique()
