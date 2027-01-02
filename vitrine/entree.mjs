// Une seule scène WebGL active par page. Les liens directs vers les portes,
// les tirages et les intérieurs ouvrent la visionneuse en pleine définition.
const accueil=document.documentElement.classList.contains('sur-plateau')
const studio=document.querySelector('#studio')
const historique=document.documentElement.classList.contains('sur-patrimoine')
if(historique){
  const espace=document.createElement('main')
  espace.id='patrimoine'
  espace.setAttribute('aria-label','Collection historique TGV 3D')
  espace.innerHTML='<p class="ph-repli">Chargement de la collection historique…</p>'
  document.body.replaceChildren(espace)
  import('./patrimoine.mjs').then(m=>m.explorer(espace)).catch(err=>{
    console.error(err)
    espace.innerHTML=`<p class="ph-repli">Chargement impossible.
      <a href="?mode=historique&amp;modele=patrick#studio">Retour à la frise</a></p>`
  })
}else if(accueil){
  for(const n of [...document.body.children])if(n!==studio)n.remove()
  studio.querySelector('[data-s="relancer"]').addEventListener('click',()=>location.reload())
  const echec=err=>{
    console.error(err)
    studio.classList.add('st-panne')
    document.querySelector('#st-wait').hidden=true
    const panneau=document.querySelector('#st-erreur')
    if(studio.dataset.mode==='historique'||new URLSearchParams(location.search).get('mode')==='historique'){
      const id=studio.dataset.modele||new URLSearchParams(location.search).get('modele')||'patrick'
      const ancien=id==='patrick'||id==='argent'
      const lien=panneau.querySelector('a'),image=panneau.querySelector('img')
      lien.href=ancien?'histoire/'+(id==='patrick'?'patrick':'atlantique')+'/':'histoire/'
      lien.textContent=ancien?'Voir la fiche et les tirages 4K':'Parcourir la chronologie'
      if(ancien){
        image.src='vitrine/memoire/'+id+'/avant.webp'
        image.alt=id==='patrick'?'TGV Sud-Est orange, rame 01':'TGV Atlantique gris et bleu, rame 361'
      }else image.hidden=true
    }
    panneau.hidden=false
  }
  import('./studio/index.mjs').then(m=>m.lancer(studio,echec)).catch(echec)
}else{
  studio.remove()
  import('./collection.mjs')
}
window.addEventListener('hashchange',()=>{
  if((location.hash==='#patrimoine')!==historique){location.reload();return}
  const actif=location.hash==='#studio'||(!location.hash&&!location.search)
  if(actif!==accueil && (actif||['#volume','#photos','#fichiers','#film'].includes(location.hash)))location.reload()
})
