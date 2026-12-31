// Une seule scène WebGL active par page. Les liens directs vers les portes,
// les tirages et les intérieurs ouvrent la visionneuse en pleine définition.
const accueil=document.documentElement.classList.contains('sur-plateau')
const studio=document.querySelector('#studio')
if(accueil){
  for(const n of [...document.body.children])if(n!==studio)n.remove()
  studio.querySelector('[data-s="relancer"]').addEventListener('click',()=>location.reload())
  const echec=err=>{
    console.error(err)
    studio.classList.add('st-panne')
    document.querySelector('#st-wait').hidden=true
    document.querySelector('#st-erreur').hidden=false
  }
  import('./studio/index.mjs').then(m=>m.lancer(studio,echec)).catch(echec)
}else{
  studio.remove()
  import('./collection.mjs')
}
window.addEventListener('hashchange',()=>{
  const actif=location.hash==='#studio'||(!location.hash&&!location.search)
  if(actif!==accueil && (actif||['#volume','#photos','#fichiers','#film'].includes(location.hash)))location.reload()
})
