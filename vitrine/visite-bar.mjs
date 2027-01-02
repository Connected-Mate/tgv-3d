import {orner} from './icones.mjs'
import {adresse,cadrage,champ,chemin,marcher,position,progression,regard,relire,reperes,tour} from './parcours-bar.mjs'

const $=sel=>document.querySelector(sel)
const tous=sel=>[...document.querySelectorAll(sel)]
const bouton=k=>$('[data-action="'+k+'"]')
const config=JSON.parse($('#parcours').textContent)
const {code,allee,legendes}=config
function cadrages(){
  const {width:w,height:h}=$('#regard').getBoundingClientRect()
  const outils=$('.rail').getBoundingClientRect()
  const haut=(outils.width>outils.height?outils:$('.entete').getBoundingClientRect()).bottom
  const bas=Math.min($('.pellicule').getBoundingClientRect().top,$('.cartel .ligne').getBoundingClientRect().top)
  const marges=h>0&&bas>haut+80?[(haut+6)/h,(bas-7)/h]:undefined
  return reperes(code,config.prises,w&&h?w/h:1,marges)
}
document.body.classList.add('pret')
let prises=cadrages()
const parametres=new URLSearchParams(location.search)
let {vue,pose,photo}=relire(code,parametres,prises)
const salon=$('#salon'),zone=$('#regard'),image=$('#epreuve'),attente=$('#attente')
const statut=$('#statut'),curseur=$('#avancer')
const minimiser=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const plan=()=>$('.pellicule [data-vue="'+vue+'"]')
const mouvement=new Map()
let salle,chargement,animation,alerte,photoNo=0,etatNo=0,raf=0,delai
let facteur=1,tx=0,ty=0,menu=null,focusPrecedent

function message(texte,duree=2800){
  clearTimeout(alerte)
  statut.textContent=texte
  statut.hidden=!texte
  if(texte&&duree)alerte=setTimeout(()=>{statut.hidden=true},duree)
}

function memoriser(instant=false){
  clearTimeout(delai)
  const copier=()=>{
    const u=adresse(location.href,vue,pose,photo,prises)
    if(u.href!==location.href)history.replaceState(null,'',u)
  }
  if(instant)copier()
  else delai=setTimeout(copier,160)
}

function affichage(){
  const avancement=progression(allee,animation?.vitesses?animation.apres:pose)
  curseur.value=Math.round(avancement*1000)
  curseur.style.setProperty('--t',(avancement*100)+'%')
  const distance=avancement*Math.abs(allee.debut-allee.fin)
  curseur.setAttribute('aria-valuetext',distance.toFixed(1).replace('.',',')+' m dans l’allée')
  bouton('reculer').disabled=avancement<=.0001
  bouton('avancer').disabled=avancement>=.9999
  bouton('plus').disabled=photo?facteur>=8:pose.focale>=84.99
  bouton('moins').disabled=photo?facteur<=1:pose.focale<=15.01
}
function ecran(){
  for(const a of tous('.pellicule a')){
    a.setAttribute('aria-current',String(a.dataset.vue===vue))
    const texte=legendes[a.dataset.vue]
    a.setAttribute('aria-label',(photo?'Voir en 4K. ':'Cadrer en 3D. ')+texte)
  }
  for(const b of tous('[data-mode]'))b.setAttribute('aria-pressed',String((b.dataset.mode==='photo')===photo))
  for(const a of tous('[data-periode]')){
    const u=new URL(a.href)
    const decor=parametres.get('decor')
    if(decor==='alpes'||decor==='foret')u.searchParams.set('decor',decor)
    if(vue==='ensemble')u.searchParams.delete('vue')
    else u.searchParams.set('vue',vue)
    if(photo)u.searchParams.set('mode','photo')
    else u.searchParams.delete('mode')
    a.href=u.href
  }
  zone.querySelector('canvas')?.toggleAttribute('hidden',photo)
  zone.setAttribute('aria-label',(photo?'Tirage. ':'Vue en trois dimensions. ')+legendes[vue])
  image.hidden=!photo
  attente.hidden=photo||!!salle
  if(!attente.hidden)attente.src=plan().querySelector('img').src
  $('#deplacement').hidden=photo
  $('#tirage').hidden=!photo
  bouton('photo').hidden=photo
  affichage()
}

function exposer(){
  const w=zone.clientWidth,h=zone.clientHeight
  const ratio=(image.naturalWidth||1)/(image.naturalHeight||1)
  const x=Math.max(0,(Math.min(w,h*ratio)*facteur-w)/2)
  const y=Math.max(0,(Math.min(h,w/ratio)*facteur-h)/2)
  tx=Math.max(-x,Math.min(x,tx))
  ty=Math.max(-y,Math.min(y,ty))
  image.style.transform=`translate3d(${tx}px,${ty}px,0) scale(${facteur})`
}

// Le curseur suit directement la main. L’œil revient doucement dans l’axe
// depuis les gros plans et conserve sa vitesse si la cible change en cours de route.
function glisser(t){
  const a=animation
  const pas=Math.max(0,Math.min(70,t-a.instant))*.001
  a.instant=t
  const mouvement={...pose}
  let arrive=true
  for(const k of ['x','y','z','focale']){
    const vitesse=a.vitesses[k]
    const ecart=pose[k]-a.apres[k]
    const pulsation=k==='x'?19:14
    const base=2*(k==='x'?10:k==='focale'?96:2.1)/pulsation
    const erreur=Math.min(base,Math.max(-base,ecart))
    const taux=Math.exp(-pulsation*pas)
    const poids=pas*(vitesse+pulsation*erreur)
    a.vitesses[k]=(vitesse-pulsation*poids)*taux
    mouvement[k]=pose[k]+(erreur+poids)*taux-erreur
    // Le curseur s’arrête aux extrémités, sans dépasser la position visée.
    if(ecart*(mouvement[k]-a.apres[k])<=0){
      mouvement[k]=a.apres[k]
      a.vitesses[k]=0
    }else if(Math.abs(ecart)>(k==='focale'?.003:.00016))arrive=false
  }
  pose=arrive?a.apres:position(code,mouvement)
  if(arrive){animation=null;memoriser(true)}
  else dessiner()
}

function tracer(t){
  raf=0
  if(photo){exposer();affichage();return}
  if(animation?.vitesses)glisser(t)
  else if(animation){
    const {avant,apres,duree,debut}=animation
    const u=Math.min(1,Math.max(0,(t-debut)/duree))
    pose=u===1?apres:chemin(code,allee,avant,apres,u)
    if(u===1){animation=null;memoriser(true)}
    else dessiner()
  }
  salle?.tracer(pose)
  affichage()
}

function dessiner(){
  if(!raf)raf=requestAnimationFrame(tracer)
}
function interrompre(){
  animation=null
  clearTimeout(delai)
}

function voyager(apres,duree){
  interrompre()
  if(minimiser()||!salle||!duree){pose=apres;memoriser(true)}
  else animation={avant:pose,apres,duree,debut:performance.now()}
  dessiner()
}

function zoom(mult,x=innerWidth/2,y=innerHeight/2){
  interrompre()
  if(photo){
    const precedent=facteur
    facteur=Math.min(8,Math.max(1,facteur*mult))
    tx-=(x-innerWidth/2-tx)*(facteur/precedent-1)
    ty-=(y-innerHeight/2-ty)*(facteur/precedent-1)
  }else{
    pose=position(code,{...pose,focale:pose.focale*mult})
    memoriser()
  }
  dessiner()
}
function defiler(t,fluide){
  const prochain=marcher(code,allee,pose,t)
  if(fluide)voyager(prochain,330)
  else if(minimiser()||!salle)voyager(prochain,0)
  else{
    if(!animation?.vitesses){
      interrompre()
      animation={instant:performance.now(),vitesses:{x:0,y:0,z:0,focale:0}}
    }
    animation.apres=prochain
    dessiner()
  }
}

function changerAngle(delta){
  interrompre()
  pose={...pose,azimut:tour(pose.azimut+delta)}
  memoriser()
  dessiner()
}

async function chargerTirage(){
  const no=++photoNo
  const vignette=plan().querySelector('img')
  image.alt=legendes[vue]
  image.src=vignette.src
  image.onload=dessiner
  const haute=new Image()
  haute.src=plan().href
  try{
    await haute.decode()
    if(no!==photoNo||!photo)return
    image.src=haute.src
    if(statut.dataset.chargement==='oui'){message('');statut.dataset.chargement=''}
  }catch{
    if(no===photoNo&&photo)message('La miniature reste accessible. Le tirage 4K est indisponible.')
  }
}

function choisir(nom,animer=true){
  const autre=nom!==vue
  vue=nom
  facteur=1;tx=ty=0
  ecran()
  if(photo){
    if(autre)chargerTirage()
    pose=regard(prises[vue])
    dessiner();memoriser(true)
  }else{
    const but=regard(prises[vue])
    const duree=autre?Math.min(1650,530+Math.abs(pose.x-but.x)*213):480
    voyager(but,animer?duree:0)
  }
}

function repli(){
  ++etatNo
  salle?.quitter()
  salle=null
  chargement=null
  if(photo)return
  basculer(true)
  statut.dataset.chargement=''
  message('Visite 3D indisponible. Les cinq tirages restent accessibles. Cliquez sur Visite 3D pour réessayer.',5600)
}

async function creer(){
  if(salle||chargement)return
  const numero=++etatNo
  zone.setAttribute('aria-busy','true')
  statut.dataset.chargement='oui'
  message('Ouverture du bar…',0)
  try{
    chargement=import('./lumiere-bar.mjs')
    const module=await chargement
    const scene=await module.ouvrir(code,zone,repli,n=>{
      if(!photo&&numero===etatNo&&statut.dataset.chargement==='oui')message(n===4?'Préparation de la lumière…':'Chargement de la salle · '+n+'/4',0)
    })
    if(numero!==etatNo){scene.quitter();return}
    salle=scene
    if(!photo)salle.tracer(pose)
    ecran()
    if(statut.dataset.chargement==='oui')message('')
  }catch{
    if(numero===etatNo)repli()
  }finally{
    if(numero===etatNo)chargement=null
    zone.removeAttribute('aria-busy')
  }
}

function basculer(tirage){
  interrompre()
  mouvement.clear()
  photo=tirage
  facteur=1;tx=ty=0
  ++photoNo
  ecran()
  memoriser(true)
  if(photo){
    if(statut.dataset.chargement==='oui')message('')
    chargerTirage()
  }else creer()
  dessiner()
}

function modal(boite){
  if(menu===boite)return
  if(menu){
    menu.classList.remove('ouverte')
    salon.inert=false
    focusPrecedent?.focus({preventScroll:true})
    menu=null
  }
  if(!boite)return
  focusPrecedent=document.activeElement
  menu=boite
  salon.inert=true
  boite.setAttribute('role','dialog')
  boite.setAttribute('aria-modal','true')
  boite.classList.add('ouverte')
  boite.querySelector('button').focus({preventScroll:true})
}
function discret(sans){
  salon.classList.toggle('discret',sans)
  $('#rouvrir').hidden=!sans
  zone.focus({preventScroll:true})
  message('')
}
function sauvegarder(blob,nom){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=nom
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function capture(){
  if(!salle||photo)return
  bouton('photo').disabled=true
  try{
    const blob=await salle.image()
    sauvegarder(blob,'TGV-3D-'+code+'-bar-'+vue+'.png')
    message('Image enregistrée')
  }catch{message('L’image n’a pas pu être créée.')}
  finally{bouton('photo').disabled=false}
}

async function original(){
  const actuel=plan().href,nom=vue,b=$('#tirage')
  b.disabled=true
  try{
    const r=await fetch(actuel)
    if(!r.ok||!r.headers.get('content-type')?.includes('image/webp'))throw Error()
    sauvegarder(await r.blob(),'TGV-3D-'+code+'-bar-'+nom+'-4K.webp')
  }catch{message('Téléchargement impossible pour le moment.')}
  finally{b.disabled=false}
}
async function partager(){
  interrompre()
  memoriser(true)
  try{await navigator.clipboard.writeText(location.href);message('Lien de la vue copié')}
  catch{message('Copiez le lien de la vue dans la barre d’adresse.')}
}
function action(k){
  if(k!=='fermer'&&menu)return
  switch(k){
    case 'aide':modal($('#notice'));break
    case 'fermer':modal(null);break
    case 'plus':zoom(1.235);break
    case 'moins':zoom(1/1.235);break
    case 'origine':choisir(vue);break
    case 'avancer':case 'reculer':{
      const t=progression(allee,animation?.apres||pose)
      defiler(t+(k==='avancer'?.68:-.68)/Math.abs(allee.fin-allee.debut),true)
      break
    }
    case 'discret':discret(true);break
    case 'montrer':discret(false);break
    case 'partager':partager();break
    case 'original':original();break
    case 'photo':capture();break
  }
}
function ecart(){
  const [a,b]=mouvement.values()
  return Math.hypot(a.x-b.x,a.y-b.y)
}
zone.addEventListener('pointerdown',e=>{
  if(e.button!==0||mouvement.size>=2)return
  interrompre()
  zone.setPointerCapture(e.pointerId)
  mouvement.set(e.pointerId,{x:e.clientX,y:e.clientY})
})
zone.addEventListener('pointermove',e=>{
  const p=mouvement.get(e.pointerId)
  if(!p)return
  const dx=e.clientX-p.x,dy=e.clientY-p.y
  const deux=mouvement.size===2
  const avant=deux?ecart():0
  p.x=e.clientX;p.y=e.clientY
  if(deux){
    const [a,b]=mouvement.values()
    if(avant>4)zoom(ecart()/avant,(a.x+b.x)/2,(a.y+b.y)/2)
    return
  }
  if(photo){tx+=dx;ty+=dy}
  else{
    const gain=champ(pose.focale,zone.clientWidth/zone.clientHeight)*Math.PI/(180*zone.clientHeight)
    pose=position(code,{...pose,azimut:pose.azimut+gain*dx,site:pose.site+gain*dy})
    memoriser()
  }
  dessiner()
})
for(const e of ['pointerup','lostpointercapture','pointercancel'])zone.addEventListener(e,ev=>{
  if(mouvement.delete(ev.pointerId))memoriser(true)
})
zone.addEventListener('wheel',e=>{
  e.preventDefault()
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?zone.clientHeight:1)
  zoom(Math.exp(-Math.max(-220,Math.min(220,delta))*.00153),e.clientX,e.clientY)
},{passive:false})
zone.addEventListener('dblclick',e=>photo?zoom(facteur>1?1/facteur:2.4,e.clientX,e.clientY):choisir(vue))
document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target))modal(null)})
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented)return
  const k=e.key.toLowerCase()
  if(menu){
    if(k==='escape')modal(null)
    if(k==='tab'){
      const l=[...menu.querySelectorAll('button,a[href]')].filter(e=>e.getClientRects().length)
      if(e.shiftKey&&document.activeElement===l[0]){l.at(-1).focus();e.preventDefault()}
      else if(!e.shiftKey&&document.activeElement===l.at(-1)){l[0].focus();e.preventDefault()}
    }
    return
  }
  if(e.target===curseur&&k.startsWith('arrow'))return
  const sens=k.endsWith('left')?-1:1
  if(k==='arrowleft'||k==='arrowright'){
    e.preventDefault()
    if(photo){
      const noms=Object.keys(prises)
      choisir(noms[(noms.indexOf(vue)+noms.length+sens)%noms.length])
    }else changerAngle(-sens*.145)
    return
  }
  const commande={h:salon.classList.contains('discret')?'montrer':'discret',escape:'montrer',r:'origine',
    '+':'plus','=':'plus','-':'moins',arrowup:'avancer',arrowdown:'reculer',p:'photo'}[k]
  if(commande&&!(photo&&k.startsWith('arrow'))){
    e.preventDefault()
    action(commande)
  }
})

orner()
for(const b of tous('[data-action]'))b.addEventListener('click',()=>action(b.dataset.action))
for(const b of tous('[data-mode]'))b.addEventListener('click',()=>{
  const prochain=b.dataset.mode==='photo'
  if(prochain!==photo)basculer(prochain)
})
for(const a of tous('.pellicule a'))a.addEventListener('click',e=>{
  if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey)return
  e.preventDefault()
  choisir(a.dataset.vue)
})
curseur.addEventListener('input',()=>defiler(Number(curseur.value)/1000,false))
curseur.addEventListener('change',()=>{if(!animation)memoriser(true)})
$('#telecharger').addEventListener('click',e=>{e.preventDefault();modal($('#fichiers'))})
const decor=parametres.get('decor')
if(decor==='foret'||decor==='alpes'){
  const u=new URL($('#retour').href)
  u.searchParams.set('decor',decor)
  $('#retour').href=u.href
}
function ajuster(){
  const cadree=cadrage(pose)===cadrage(regard(prises[vue]))
  prises=cadrages()
  if(cadree)pose=regard(prises[vue])
}
window.addEventListener('resize',()=>{
  ajuster()
  salle?.redimensionner()
  dessiner()
})
document.fonts.ready.then(()=>{
  ajuster()
  dessiner()
})
window.addEventListener('pagehide',e=>{
  if(!e.persisted){++etatNo;salle?.quitter()}
})
const fichiers=location.hash==='#fichiers'
basculer(photo)
if(fichiers)modal($('#fichiers'))
