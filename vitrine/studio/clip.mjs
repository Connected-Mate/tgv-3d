// Enregistrement local du canevas WebGL. Aucun enregistrement de l’écran
// ni de la page, aucun flux de caméra ou de micro et aucun transfert réseau.
import {format,filmer} from './prise.mjs'
import {duree} from './travelling.mjs'
import {anciennes,disponible} from './chronologie.mjs'

// Le décor peut changer en cours de prise. La collection et la rame
// doivent rester celles choisies avant le chargement des panoramas.
export function sujetExact({mode,modele},studio,scene){
  if(!disponible(mode,modele)||studio.dataset.mode!==mode||studio.dataset.modele!==modele||
     scene.modele!==modele||scene.decor!==studio.dataset.decor)return false
  const trio=modele==='trio'
  let visibles=0
  for(const [id,{groupe}] of scene.rames){
    if(!groupe.visible)continue
    if(trio){
      if(!scene.liste.includes(id)||anciennes.includes(id))return false
    }else if(id!==modele)return false
    visibles++
  }
  return visibles===(trio?3:1)
}

export function enregistreur(studio,scene,arreter,toast){
  const trouver=s=>studio.querySelector(s)
  const bouton=trouver('[data-s="filmer"]'),etat=trouver('#st-prise')
  const minuterie=etat.querySelector('time'),lecture=trouver('#st-clip')
  const video=lecture.querySelector('video'),lien=lecture.querySelector('a')
  const partager=trouver('#st-partage'),info=trouver('#st-tirage')
  const canvas=scene.canvas,mime=format(canvas)
  let enCours,sauvegarde,source,delai,origine,init,secondes,ouvrage,ouverture
  bouton.hidden=!mime
  function laisser(){
    video.pause()
    video.removeAttribute('src')
    video.load()
    lien.removeAttribute('href')
    if(source)URL.revokeObjectURL(source)
    source=ouvrage=null
  }
  lecture.addEventListener('close',()=>{
    laisser()
    bouton.focus({preventScroll:true})
  })
  lecture.addEventListener('click',e=>{if(e.target===lecture)lecture.close()})
  partager.addEventListener('click',async()=>{
    if(!ouvrage)return
    try{await navigator.share({files:[ouvrage]})}
    catch(e){if(e.name!=='AbortError')partager.hidden=true}
  })
  function terminer(){
    if(!enCours)return
    clearTimeout(delai)
    etat.hidden=true
    const action=enCours
    enCours=null
    sauvegarde=true
    bouton.disabled=true
    action.arreter()
  }
  function restaurer(){
    if(enCours)arreter()
    sauvegarde=false
    bouton.disabled=false
  }
  function proposer({blob,extension}){
    restaurer()
    if(!ouverture)return
    if(blob.size<1000||performance.now()-init<340){
      toast('Prise trop courte. Relancez le travelling.')
      return
    }
    const {modele,lieux}=ouverture
    const decor=lieux.size>1?'multi':ouverture.decor
    const lieu=lieux.size>1?lieux.size+' décors':ouverture.lieu
    source=URL.createObjectURL(blob)
    lien.href=video.src=source
    lien.download=['tgv-3d',modele,decor].join('-')+'.'+extension
    info.textContent=ouverture.nom+' · '+lieu+' · '+extension.toUpperCase()+' · '+
      (blob.size/1e6).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo'
    partager.hidden=true
    try{if(navigator.canShare&&window.File){
      const fichier=new File([blob],lien.download,{type:blob.type.split(';')[0]})
      if(navigator.canShare({files:[fichier]})){
        ouvrage=fichier
        partager.hidden=false
      }
    }}catch{partager.hidden=true}
    lecture.showModal()
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)video.play().catch(()=>{})
  }
  function erreur(){
    restaurer()
    toast('La vidéo n’a pas pu être enregistrée dans ce navigateur.',4500)
  }
  function debut(sujet){
    if(!mime||sauvegarde||enCours||lecture.open)return false
    if(!sujetExact(sujet,studio,scene)||sujet.decor!==scene.decor){
      toast('La scène a changé. Relancez la prise sur la rame choisie.')
      return false
    }
    init=performance.now()
    const {modele,decor}=sujet
    const nom=trouver('#st-titre').textContent+(anciennes.includes(modele)?' · '+trouver('#st-ref').textContent:'')
    ouverture={...sujet,lieux:new Set([decor]),nom,lieu:trouver('[data-monde="'+decor+'"] span').textContent}
    try{
      enCours=filmer(canvas,mime)
      enCours.fini.then(proposer).catch(erreur)
    }catch{erreur();return false}
    secondes=-1;origine=null
    etat.hidden=false
    minuterie.textContent='0:'+duree
    // Filet de sécurité si le navigateur suspend le rafraîchissement.
    delai=setTimeout(arreter,(duree+2)*1000)
    return true
  }
  function lieu(nom){if(enCours)ouverture.lieux.add(nom)}
  function avancer(t){
    if(!enCours)return
    if(!sujetExact(ouverture,studio,scene)){arreter();return}
    origine??=t
    const ecoule=(t-origine)*.001
    const reste=Math.max(0,Math.ceil(duree-ecoule))
    if(reste!==secondes){
      secondes=reste
      minuterie.textContent='0:'+String(reste).padStart(2,'0')
    }
    if(ecoule>=duree)arreter()
  }
  document.addEventListener('visibilitychange',()=>{if(enCours&&document.hidden)arreter()})
  window.addEventListener('pagehide',()=>{
    ouverture=null
    if(enCours)arreter()
    if(lecture.open)lecture.close()
    laisser()
  })
  return {debut,terminer,avancer,lecture,lieu,get actif(){return !!enCours}}
}

// Avant la prise, charger les ressources des autres lieux à la demande.
// La chauffe dessine toutes les variantes dans la même tâche et remet la
// caméra sur le lieu actuel avant que le navigateur ne compose sa page.
export function mixage(studio,scene,appliquer){
  const boutons=[...studio.querySelectorAll('[data-plan]')]
  const lieux=boutons.map(b=>b.dataset.plan)
  const panneau=studio.querySelector('#st-mixage'),auto=studio.querySelector('#st-auto')
  const charge=studio.querySelector('#st-wait'),vite=studio.querySelector('#st-sans-attente')
  const progression=charge.querySelector('progress')
  let interrompreAttente,choix,initial,origine,suivant
  let actifs=false

  function afficher(nom){
    for(const b of boutons)b.setAttribute('aria-pressed',String(b.dataset.plan===nom))
  }
  function cycle(actif){
    auto.setAttribute('aria-pressed',String(actif))
    if(actif){initial=scene.decor;suivant=1;origine=null}
  }
  function changer(nom){
    if(!actifs||!lieux.includes(nom))return
    cycle(false)
    choix=nom
  }
  auto.addEventListener('click',()=>cycle(auto.getAttribute('aria-pressed')!=='true'))
  for(const b of boutons)b.addEventListener('click',()=>changer(b.dataset.plan))
  function fermer(){
    interrompreAttente?.()
    interrompreAttente=null;actifs=false;choix=null
    panneau.hidden=true
    studio.classList.remove('st-en-prise')
  }
  async function preparer(){
    if(scene.modele==='trio')return false
    const {modele,decor}=scene
    const autres=lieux.filter(k=>k!==decor)
    if(navigator.connection?.saveData&&autres.some(k=>k!=='studio'&&!scene.milieu?.lieux.has(k)))return false
    let fini=0,reveil
    const progres=()=>{
      const f=.07+fini*.43
      progression.value=f
      charge.querySelector('.st-taux').textContent=Math.round(100*f)+' %'
    }
    const passer=new Promise(ok=>{
      interrompreAttente=()=>ok(false)
      reveil=setTimeout(interrompreAttente,16000)
    })
    const sansAttendre=interrompreAttente
    vite.addEventListener('click',sansAttendre)
    charge.querySelector('.st-phase').textContent='Préparation des décors'
    progres()
    const signal=setTimeout(()=>{charge.hidden=false;vite.hidden=false},300)
    try{
      const importes=Promise.all(autres.map(async k=>{
        await scene.preparer(modele,k)
        if(interrompreAttente===sansAttendre){fini++;progres()}
      }))
      const prets=await Promise.race([importes,passer])
      if(!prets||scene.perte||interrompreAttente!==sansAttendre)return false
      try{
        for(const k of autres){scene.installer(modele,k,true);scene.tracer()}
      }finally{
        scene.installer(modele,decor,true)
        scene.tracer()
      }
      return true
    }catch{
      // Un lieu manquant n’empêche pas d’enregistrer la scène déjà ouverte.
      return false
    }finally{
      clearTimeout(signal);clearTimeout(reveil)
      vite.removeEventListener('click',sansAttendre)
      if(!interrompreAttente||interrompreAttente===sansAttendre){
        interrompreAttente=null
        charge.hidden=true;vite.hidden=true
      }
    }
  }
  function ouvrir(){
    actifs=true
    panneau.hidden=false
    studio.classList.add('st-en-prise')
    afficher(scene.decor);cycle(false)
    auto.disabled=false
  }
  function avancer(secondes){
    if(!actifs)return
    if(auto.getAttribute('aria-pressed')==='true'){
      origine??=secondes
      const pas=(duree-origine)*.25
      if(suivant<=lieux.length&&secondes>=origine+pas*suivant){
        choix=lieux[(lieux.indexOf(initial)+suivant)%lieux.length];suivant++
      }
    }else if(secondes>=duree-2.4)auto.disabled=true
    if(choix&&scene.decor!==choix){
      scene.installer(scene.modele,choix,true)
      afficher(choix)
      appliquer(choix)
    }
    choix=null
  }
  return {preparer,ouvrir,changer,avancer,fermer}
}
