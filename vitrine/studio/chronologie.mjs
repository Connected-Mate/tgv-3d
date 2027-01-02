// Une date situe une série ou une rénovation. Ce n’est ni la date de
// livraison de la rame choisie, ni nécessairement celle de sa livrée.
const flotte='https://www.tgvinoui.sncf/voyager/voyager-avec-tgv-inoui/tout-savoir-sur-la-flotte-tgv-inoui'
export const etapes=[
  {id:'patrick',annee:1981,nom:'Patrick',base:'reseau',numero:'01',serie:'TGV Sud-Est',
   texte:'Le TGV relie Paris à Lyon. Patrick, livré en 1978, porte l’orange vif du Sud-Est.',
   source:'https://patrimoine.sncf.com/2024/10/31/le-premier-tgv-ne-date-pas-de-1981-mais-de-1971/'},
  {id:'argent',annee:1989,nom:'Atlantique',base:'atlantique',numero:'361',serie:'TGV Atlantique',
   texte:'L’Atlantique adopte le gris argent et le bleu. La rame 361 rejoint la série en 1990.',
   source:flotte},
  {id:'reseau',annee:1992,nom:'Réseau',
   texte:'Le TGV Réseau arrive avant la LGV Nord, ouverte en 1993.',
   source:flotte},
  {id:'duplex',annee:1996,nom:'Duplex',
   texte:'Le Duplex est le premier TGV à deux niveaux.',
   source:'https://www.alstom.com/fr/press-releases-news/2004/1/La-SNCF-commande-7rames-et-15troncons-TGV-Duplex-pour-un-montant-de-235millions-20040114'},
  {id:'oceane',annee:2016,nom:'Océane',
   texte:'Océane relie Paris à Bordeaux dès décembre 2016.',
   source:'https://www.alstom.com/fr/press-releases-news/2017/3/alstom-fournira-15-rames-euroduplex-oceane-a-sncf-pour-la-lgv-sud-europe-atlantique-'},
  {id:'atlantique',annee:2021,nom:'Atlantique rénové',court:'Rénovation',
   texte:'La rame 361 rénovée porte la livrée INOUI.',
   source:flotte},
  {id:'m',annee:2026,nom:'TGV M',
   texte:'Le TGV M entre en service. Ses motrices plus courtes libèrent de la place pour une neuvième voiture.',
   source:'https://www.alstom.com/fr/press-releases-news/2026/11/alstom-celebre-lentree-en-service-du-tgv-de-nouvelle-generation-premiere-declinaison-de-sa-plateforme-avelia-horizon'}
]
const inoui=['trio','m','duplex','atlantique','oceane','reseau']
const histoire=etapes.map(e=>e.id)
export const anciennes=etapes.filter(e=>e.base).map(e=>e.id)
export const mondes=['studio','foret','alpes']

export function disponible(mode,id){
  return mode==='historique'?histoire.includes(id):mode==='inoui'&&inoui.includes(id)
}

// Les deux livrées ont leurs propres GLB et leurs propres identifiants.
// On ne reprend que les dimensions et la disposition des caisses, sans
// associer les photos ni les salons des rames de la collection INOUI.
export function rameHistorique(id,collection){
  const fiche=etapes.find(e=>e.id===id&&e.base)
  if(!fiche)return null
  const {decks,cars,length,power,caisses}=collection[fiche.base]
  // Le portillon du bar est côté R5 sur les deux séries, côté R3 sur le
  // Réseau qui fournit les autres positions des accès du Sud-Est.
  const composition=caisses.map(c=>({...c}))
  const bar=composition[3]
  if(bar.porte<bar.center)bar.porte=2*bar.center-bar.porte
  return {id,name:fiche.nom,number:fiche.numero,series:fiche.serie,
    decks,cars,length,power,caisses:composition,images:[]}
}

export function lireStudio(params){
  const mode=params.get('mode')==='historique'?'historique':'inoui'
  const liste=mode==='historique'?histoire:inoui
  const modele=params.get('modele'),decor=params.get('decor')
  const id=liste.includes(modele)?modele:liste[0]
  const monde=mondes.includes(decor)?decor:'studio'
  return {mode,id:id==='trio'&&monde!=='studio'?'m':id,monde}
}

export function adresseStudio(href,{mode,id,monde}){
  const u=new URL(href)
  for(const cle of ['mode','modele','decor'])u.searchParams.delete(cle)
  if(mode==='historique')u.searchParams.set('mode','historique')
  if(id!=='trio')u.searchParams.set('modele',id)
  if(monde!=='studio')u.searchParams.set('decor',monde)
  if(id!=='trio'||u.hash)u.hash='studio'
  return u
}

export function suivant({mode,id},pas){
  // La collection courante tourne en boucle. La frise s’arrête aux extrémités.
  if(mode==='historique')return histoire[histoire.indexOf(id)+pas]
  return inoui[(inoui.indexOf(id)+pas+inoui.length)%inoui.length]
}

export function lienRame(id,page,monde='studio'){
  if(anciennes.includes(id)){
    const decor=monde!=='studio'&&mondes.includes(monde)?'&decor='+monde:''
    if(page==='bord'){
      const serie=id==='patrick'?'patrick':'atlantique'
      return 'histoire/'+serie+'/bar/'+(decor?'?'+decor.slice(1):'')
    }
    return '?mode=historique&modele='+id+decor+'#patrimoine'
  }
  return '?rame='+(id==='trio'?'m':id)+(page==='bord'?'&espace=salon-1#volume':'#'+page)
}

// On attend la pose effective de la rame avant de démarrer ses cinq secondes
// de lecture. Une connexion lente ne raccourcit pas ce temps de consultation.
export function lectureChronologie(avancer,indiquer){
  let minuteur,active=false
  function pause(){
    clearTimeout(minuteur)
    if(!active)return
    active=false
    indiquer(false)
  }
  function montrer(id){
    clearTimeout(minuteur)
    if(!active)return
    const prochain=suivant({mode:'historique',id},1)
    if(!prochain)return pause()
    minuteur=setTimeout(()=>avancer(prochain),5000)
  }
  function basculer(id){
    if(active)return pause()
    active=true
    indiquer(true)
    if(id===histoire.at(-1))avancer(histoire[0])
    else montrer(id)
  }
  return {montrer,basculer,pause}
}

export function chronologie(root,ico,avancer){
  const $=s=>root.querySelector(s)
  const titreInitial=document.title
  const modes=document.createElement('div')
  modes.className='st-modes'
  modes.setAttribute('role','group')
  modes.setAttribute('aria-label','Collection du studio')
  modes.innerHTML=`<button type="button" data-mode="inoui">INOUI</button>
    <button type="button" data-mode="historique">Historique</button>`
  $('.st-header nav a[href="#studio"]').replaceWith(modes)
  // Les trois vignettes d’origine montrent le TGV M. La frise ne reprend
  // que le paysage au-dessus de la rame, sans télécharger d’autre image.
  for(const image of root.querySelectorAll('.st-lieux img')){
    const cadre=document.createElement('picture')
    image.replaceWith(cadre)
    cadre.append(image)
  }
  const frise=document.createElement('section')
  frise.id='st-frise'
  frise.hidden=true
  frise.setAttribute('aria-label','Les générations du TGV')
  frise.innerHTML=`<div class="st-calendrier">
    <button id="st-defiler" data-s="defiler" type="button"></button>
    <div class="st-jalons" role="group" aria-label="Étapes de la chronologie">
      ${etapes.map(e=>`<button data-jalon="${e.id}" type="button"
          aria-label="${e.annee} · ${e.nom}" title="${e.annee} · ${e.nom}">
        <time datetime="${e.annee}">${e.annee}</time><span>${e.nom}</span>
        ${e.court?'<span class="st-court">'+e.court+'</span>':''}
      </button>`).join('')}
    </div>
  </div>
  <p class="st-date"><span aria-live="polite" aria-atomic="true"></span>
    <a target="_blank" rel="noopener noreferrer">Source ↗</a></p>`
  $('#st-haut').append(frise)
  $('#st-aide dl').insertAdjacentHTML('afterbegin',`<dt>Remonter le temps</dt>
    <dd>Dans Historique, choisissez une année ou lancez la lecture de la frise. Les deux premières rames
    portent leurs couleurs d’origine. Les suivantes sont montrées en version INOUI. Les années indiquent
    l’arrivée d’une série ou sa rénovation. Utilisez les flèches pour passer d’une rame à l’autre.
    <a href="histoire/">Consulter les fiches historiques et les tirages en 4K.</a></dd>`)

  const jalons=[...frise.querySelectorAll('[data-jalon]')]
  const defiler=$('#st-defiler')
  function indiquer(actif){
    defiler.setAttribute('aria-pressed',actif)
    defiler.title=actif?'Suspendre la chronologie':'Lire la chronologie'
    defiler.setAttribute('aria-label',defiler.title)
    defiler.innerHTML=ico(actif?'pause':'lecture',16)
  }
  const lecture=lectureChronologie(avancer,indiquer)
  indiquer(false)
  function basculer(){
    if(!frise.hidden&&!document.hidden)lecture.basculer(root.dataset.modele)
  }
  function montrer(mode,id){
    root.dataset.mode=mode
    const historique=mode==='historique'
    const ancien=anciennes.includes(id)
    for(const b of modes.children)b.setAttribute('aria-pressed',b.dataset.mode===mode)
    frise.hidden=!historique
    $('.st-retour').hidden=historique
    $('[data-page-st="bord"]').textContent=ancien?'Voiture-bar':'À bord'
    for(const lien of root.querySelectorAll('.st-header nav>a')){
      lien.hidden=lien.hasAttribute('data-archives')?!historique:historique
      if(lien.hasAttribute('data-archives'))lien.href=ancien?'histoire/'+(id==='patrick'?'patrick':'atlantique')+'/':'histoire/'
    }
    const pos=histoire.indexOf(id)
    $('[data-s="avant"]').disabled=historique&&pos===0
    $('[data-s="apres"]').disabled=historique&&pos===histoire.length-1
    if(!historique){document.title=titreInitial;lecture.pause();return}
    const etape=etapes[pos]
    document.title=etape.annee+' · '+etape.nom+' · Historique · TGV 3D'
    for(const b of jalons){
      const actif=b.dataset.jalon===id
      b.setAttribute('aria-pressed',actif)
      b.tabIndex=actif?0:-1
    }
    if(jalons.includes(document.activeElement))jalons[pos].focus({preventScroll:true})
    $('.st-date span').textContent=etape.texte
    $('.st-date a').href=etape.source
    $('.st-date a').setAttribute('aria-label','Source historique de '+etape.annee+' (nouvel onglet)')
    lecture.montrer(id)
  }
  return {montrer,basculer,pause:lecture.pause}
}
