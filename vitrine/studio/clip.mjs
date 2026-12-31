// Enregistrement local du canevas WebGL. Aucun enregistrement de l’écran
// ni de la page, aucun flux de caméra ou de micro et aucun transfert réseau.
import {format,filmer} from './prise.mjs'
import {duree} from './travelling.mjs'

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
    const {modele,decor}=ouverture
    source=URL.createObjectURL(blob)
    lien.href=video.src=source
    lien.download=['tgv-3d',modele,decor].join('-')+'.'+extension
    info.textContent=ouverture.nom+' · '+ouverture.lieu+' · '+extension.toUpperCase()+' · '+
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
  function debut(){
    if(!mime||sauvegarde||enCours||lecture.open)return false
    init=performance.now()
    const {modele,decor}=studio.dataset
    ouverture={modele,decor,nom:trouver('#st-titre').textContent,lieu:trouver('[data-monde="'+decor+'"] span').textContent}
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
  function avancer(t){
    if(!enCours)return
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
  return {debut,terminer,avancer,lecture,get actif(){return !!enCours}}
}
