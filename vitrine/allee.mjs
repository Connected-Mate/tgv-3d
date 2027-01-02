import {dessin} from './icones.mjs'

// Les contrôles restent en place lors d’un glissement. L’URL est mise à jour
// à la fin du geste ou de la marche, jamais à la cadence des images.
export function commandeAllee(element,disponible,enregistrer,refermer){
  const bouton=element.querySelector('button'),curseur=element.querySelector('input')
  const compteur=element.querySelector('span')
  const reduit=matchMedia('(prefers-reduced-motion: reduce)')
  let actuel,libelle='',position=''
  function actualiser(fin=false){
    const v=disponible(),c=v?.vue
    if(actuel&&actuel!==c)actuel.marche=null
    actuel=c
    element.hidden=!c?.longueurAllee
    if(element.hidden)return
    const texte=c.marche?'Pause':c.recul?'Reculer':'Avancer'
    if(texte!==libelle){
      libelle=texte
      bouton.innerHTML=dessin(c.marche?'pause':'lecture',15)+texte
      bouton.setAttribute('aria-label',c.marche?'Pause dans l’allée':texte+' dans l’allée'+(reduit.matches?' d’un mètre':''))
    }
    const longueur=c.longueurAllee,distance=Math.round(c.distanceAllee*10)/10
    const cle=distance+'/'+longueur
    if(cle!==position){
      position=cle
      curseur.max=longueur
      curseur.value=distance
      const metres=distance.toFixed(1).replace('.',',')
      curseur.setAttribute('aria-valuetext',metres+' m sur '+String(longueur).replace('.',',')+' m')
      curseur.style.setProperty('--avance',100*distance/longueur+'%')
      compteur.textContent=metres+' m'
    }
    if(fin)enregistrer()
  }
  function arreter(ecrire=true){
    if(!actuel?.marche)return false
    actuel.marche=null
    actuel.demande()
    actualiser(ecrire)
    return true
  }
  function aller(metres){
    const v=disponible(),c=v?.vue
    if(!c?.longueurAllee)return
    c.marche=null
    v.deplacer()
    c.placerAllee(metres)
    c.recul=c.distanceAllee>=c.longueurAllee-.001
    c.demande()
    actualiser()
  }
  bouton.addEventListener('click',()=>{
    refermer()
    if(arreter())return
    const c=disponible()?.vue
    if(!c?.longueurAllee)return
    if(reduit.matches){
      const retour=c.recul
      aller(c.distanceAllee+(retour?-1:1))
      if(retour)c.recul=c.distanceAllee>.001
      actualiser(true)
    }else{
      c.marcher()
      actualiser()
    }
  })
  curseur.addEventListener('pointerdown',()=>{refermer();arreter()})
  curseur.addEventListener('input',()=>aller(curseur.valueAsNumber))
  curseur.addEventListener('change',()=>actualiser(true))
  reduit.addEventListener('change',()=>{libelle='';arreter();actualiser()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)arreter()})
  return {actualiser,arreter}
}
