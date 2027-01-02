// Les indices désignent les nœuds du GLB d'origine. Un même mesh peut être
// instancié à plusieurs endroits de la rame, notamment sous les bogies.
export function reperer(gl, spec, index, mode='isolé') {
  const n=spec.cars, fin=n+1
  if(!Number.isInteger(index)||index<0||index>fin)throw new RangeError('Véhicule inconnu')
  if(mode!=='isolé'&&mode!=='série')throw new RangeError('Mode de découpe inconnu')
  const verifier=(ok,detail)=>{
    if(!ok)throw new Error('Structure de rame inattendue · '+detail)
  }
  const origine=index===0?0:index===fin?spec.length-spec.power:spec.caisses[index-1].x
  const {nodes}=gl, nom=i=>nodes[i].name, enfants=i=>nodes[i].children??[]
  const racines=gl.scenes[gl.scene??0].nodes, racine=racines[0]
  verifier(racines.length===1&&nom(racine).endsWith(' '+spec.number),'numéro de rame')
  const acces=enfants(racine).find(i=>nom(i)==='Acces_voyageurs')
  const corps=enfants(racine).find(i=>i!==acces)
  verifier(enfants(racine).length===2&&acces!==undefined,'accès voyageurs')

  // Les pivots de la structure sont parallèles à X, parfois retournés.
  // Le corps du M a aussi une translation. Ne pas trier sur le X local.
  const x=[], sens=[]
  function placer(i,parent) {
    const {matrix:m,translation,rotation,scale}=nodes[i]
    verifier(!rotation&&!scale&&(!m||(Math.abs(m[0])===1&&Math.abs(m[4])+Math.abs(m[8])<1e-8)),'axe longitudinal')
    const signe=sens[parent]??1
    x[i]=(x[parent]??0)+signe*(m?.[12]??translation?.[0]??0)
    sens[i]=signe*(m?.[0]??1)
  }
  placer(racine)
  placer(corps,racine)
  function ordonner(parent) {
    const liste=[...enfants(parent)]
    for(const i of liste)placer(i,parent)
    return liste.sort((a,b)=>x[a]-x[b])
  }
  const elements=ordonner(corps)
  const maillages=new Set()
  function inclure(i) {
    if(nodes[i].mesh!==undefined)maillages.add(i)
    for(const j of enfants(i))inclure(j)
  }
  // Une articulation appartient à la remorque précédente en série. Pour
  // une pièce isolée, la remorque suivante en reçoit aussi un exemplaire.
  function prendre(i,proprietaire,partage=false) {
    if(index===proprietaire||(partage&&mode==='isolé'&&index===proprietaire+1))inclure(i)
  }
  if(spec.id==='m') {
    verifier(elements.length===n+2,'nombre de caisses du M')
    for(const k of [0,fin]) {
      // Chaque motrice contient aussi le module terminal et le bogie extérieur
      // de la remorque voisine. Séparer ces deux branches à chaque extrémité.
      const branches=ordonner(elements[k])
      verifier(branches.length===2,'module terminal')
      const [motrice,module]=k===0?branches:branches.reverse()
      verifier(enfants(module).some(i=>nom(i)==='Bogie Porteur'),'bogie terminal')
      prendre(motrice,k)
      prendre(module,k===0?1:n)
    }
    for(let k=1;k<=n;k++) {
      // Le châssis et les deux essieux sont trois frères, à côté de la caisse.
      const piece=elements[k]
      let bogie=0
      for(const i of enfants(piece)) {
        const partage=nom(i)==='Bogie Porteur'||/^Essieu\d+ Jante$/.test(nom(i))
        if(partage)bogie++
        prendre(i,k,partage)
      }
      verifier(bogie===(k===n?0:3),'essieux du M')
    }
  } else {
    // Bogies et soufflets indépendants. Sur le Sud-Est, le bogie sous
    // chaque extrémité du tronçon articulé est également moteur. Il doit
    // rester avec la remorque, y compris lorsqu’elle est prélevée seule.
    const moteurs=elements.filter(i=>nom(i)==='Bogie moteur')
    const porteurs=elements.filter(i=>nom(i)==='Bogie porteur')
    const caisses=elements.filter(i=>/^Voiture \d+\b/.test(nom(i)))
    const ensembles=elements.filter(i=>nom(i)==='Ensemble')
    const pse=spec.id==='patrick'
    verifier(moteurs.length===(pse?6:4)&&porteurs.length===(pse?n-1:n+1)&&caisses.length===n&&
      ensembles.length===n+3&&elements.length===3*n+8,'composition')
    prendre(ensembles[0],0)
    prendre(ensembles[n+2],fin)
    if(pse){
      const terminaux=moteurs.splice(2,2)
      verifier(x[terminaux[0]]<x[porteurs[0]]&&x[terminaux[1]]>x[porteurs.at(-1)],'bogies du Sud-Est')
      porteurs.unshift(terminaux[0])
      porteurs.push(terminaux[1])
    }
    moteurs.forEach((i,k)=>prendre(i,k<2?0:fin))
    caisses.forEach((i,k)=>{
      verifier(Number(nom(i).split(' ')[1])===k+1,'ordre des caisses')
      prendre(i,k+1)
    })
    porteurs.forEach((i,k)=>{
      const partage=k>0&&k<n
      prendre(i,Math.max(1,k),partage)
      prendre(ensembles[k+1],Math.max(1,k),partage)
    })
  }
  for(const i of enfants(acces)) {
    const repere=/^(?:Plateforme|Porte|Marche)_R(\d\d)(?:_[GD])?$/.exec(nom(i))
    verifier(repere&&+repere[1]>=1&&+repere[1]<=n,'plateforme')
    prendre(i,+repere[1])
  }
  verifier(maillages.size>0,'véhicule vide')
  return {maillages,origine}
}
