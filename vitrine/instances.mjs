import * as T from 'three'

// Les GLB extérieurs sont fixes, hormis les sous-arbres animés des accès.
// Ne traiter que les feuilles. Les boîtes sont exprimées en mètres dans
// le repère de la rame et restent valables lorsque la caméra se déplace.
export function regrouper(rame) {
  const groupes=new Map(),simples=[],lots=[]
  const inverse=new T.Matrix4(),vp=new T.Matrix4(),champ=new T.Frustum()
  rame.updateWorldMatrix(true,true)
  inverse.copy(rame.matrixWorld).invert()
  function lire(o){
    if(!o.visible||/^(Porte|Marche)_R\d+_[GD]$/.test(o.name))return
    if(o.children.length){for(const enfant of o.children)lire(enfant);return}
    const m=o.material,g=o.geometry
    if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.morphTargetInfluences||!m?.isMeshStandardMaterial)return
    if(!g.boundingBox)g.computeBoundingBox()
    const matrice=new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld)
    const boite=g.boundingBox.clone().applyMatrix4(matrice).expandByScalar(.002)
    const piece={o,matrice,boite}
    // Le vernis utilise modelMatrix et les vitrages exigent un tri indépendant.
    const cle=m.customProgramCacheKey()
    if(m.transparent||m.transmission||matrice.determinant()<=0||
      m.onBeforeCompile!==T.Material.prototype.onBeforeCompile&&(!cle.includes('-eclairement-')||cle.includes('-tgv-laque-'))){
      simples.push(piece);return
    }
    const nom=g.id+'/'+m.id+'/'+Number(o.castShadow)+'/'+Number(o.receiveShadow)
    if(!groupes.has(nom))groupes.set(nom,[])
    groupes.get(nom).push(piece)
  }
  lire(rame)
  for(const pieces of groupes.values()){
    if(pieces.length<2){simples.push(...pieces);continue}
    const {o}=pieces[0]
    // Three met en cache les matrices d’instances par objet et par image.
    // La passe d’ombre renseigne ce cache après l’incrément du compteur.
    // Le rendu suivant (souvent le reflet du sol) ne doit pas relire les
    // positions de la caméra précédente. Les deux jeux partagent la géométrie.
    const tampons=Array.from({length:2},()=>{
      const lot=new T.InstancedMesh(o.geometry,o.material,pieces.length)
      lot.receiveShadow=o.receiveShadow
      lot.castShadow=o.castShadow
      lot.visible=false
      lot.frustumCulled=false
      lot.instanceMatrix.setUsage(T.DynamicDrawUsage)
      // Raycaster parcourt les originaux, même lorsque le rendu est masqué.
      lot.raycast=()=>{}
      o.geometry.addEventListener('dispose',()=>lot.dispose())
      rame.add(lot)
      return {lot,ordre:[]}
    })
    lots.push({tampons,pieces})
  }

  let index=0
  return function selection(rendu,scene,camera) {
    index=1-index
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(rame.matrixWorld)
    champ.setFromProjectionMatrix(vp)
    // Le champ de la lumière dépasse souvent le cadrage de la photo.
    // Ajouter les pièces qui y projettent une ombre, y compris hors champ.
    let ombre=null
    if(rendu.shadowMap.enabled&&(rendu.shadowMap.autoUpdate||rendu.shadowMap.needsUpdate)){
      const cle=scene.children.find(o=>o.isDirectionalLight&&o.castShadow)
      if(cle){
        cle.shadow.updateMatrices(cle)
        ombre=cle.shadow.getFrustum()
      }
    }
    for(const {o,boite} of simples){
      o.visible=champ.intersectsBox(boite)||!!(ombre&&o.castShadow&&ombre.intersectsObject(o))
    }
    for(const {tampons,pieces} of lots){
      tampons[1-index].lot.visible=false
      const {lot,ordre}=tampons[index]
      let n=0,modifie=false
      for(const piece of pieces){
        const {o,boite}=piece
        // Même transformation dans le GPU pendant le mouvement et à l’arrêt.
        // Le passage du maillage individuel à une instance décale les reflets
        // et certains contours d'une fraction de pixel quand l'ombre se fige.
        o.visible=false
        if(!champ.intersectsBox(boite)&&!(ombre&&o.castShadow&&ombre.intersectsObject(o)))continue
        if(ordre[n]!==piece){
          ordre[n]=piece
          lot.setMatrixAt(n,piece.matrice)
          modifie=true
        }
        n++
      }
      lot.visible=n!==0
      lot.count=n
      if(modifie)lot.instanceMatrix.needsUpdate=true
    }
  }
}
