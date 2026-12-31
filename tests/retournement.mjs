// node tests/retournement.mjs http://127.0.0.1:8000/ dossier-neuf [m,atlantique,...] [--deux-cotes]
// Un aller, des pressions sur Rapprocher jusqu’à la butée, puis le retour en gros plan.
// --deux-cotes répète l’essai en commençant à droite. Pas simulé de 40 ms entre deux PNG.
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const cas=new Map([
  ['m',['porte',3]],['atlantique',['roues',0]],['oceane',['toit',0]],
  ['duplex',['raccord',0]],['reseau',['nez',0]]
])
const [url,sortie,...args]=process.argv.slice(2)
const deuxCotes=args.at(-1)==='--deux-cotes'
if(deuxCotes)args.pop()
assert.ok(args.length<=1,'Liste de rames attendue avant --deux-cotes')
const choix=args[0]?.split(',')??[...cas.keys()]
assert.ok(choix.every(id=>cas.has(id))&&new Set(choix).size===choix.length,'Liste de rames incorrecte')
assert.ok(sortie&&['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname))
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const pas=40
const erreurs=[],bilans=[]
const json=(nom,objet)=>writeFile(nom,JSON.stringify(objet,null,2)+'\n',{flag:'wx'})

// Injecté exclusivement par Playwright, dans le module qui importe déjà Three.
function instrumenter(Volume,T){
  const installer=Volume.prototype.installer
  Volume.prototype.installer=function(...a){
    globalThis.prise=this
    return installer.apply(this,a)
  }
  globalThis.preparerMesure=()=>{
    const v=globalThis.prise,{vue,canvas,objectif}=v
    cancelAnimationFrame(v.trame)
    v.demande=()=>{}
    v.dpr=v.rapide=1
    const miniature=document.createElement('canvas')
    const echelle=192/Math.max(v.largeur,v.hauteur)
    miniature.width=Math.round(echelle*v.largeur)
    miniature.height=Math.round(echelle*v.hauteur)
    const {width:w,height:h}=miniature
    const ctx=miniature.getContext('2d',{willReadFrequently:true})
    const pixels=()=>{
      ctx.clearRect(0,0,w,h)
      ctx.drawImage(canvas,0,0,w,h)
      return ctx.getImageData(0,0,w,h).data
    }
    const rayon=new T.Raycaster()
    let precedent
    globalThis.mesurer=()=>{
      if(!v.tracer(!!vue.mouvement)||v.rendu.getContext().isContextLost())throw Error('Rendu perdu')
      const image=canvas.toDataURL('image/png')
      if(!image.startsWith('data:image/png;base64,'))throw Error('PNG absent')
      const couleur=pixels()
      let difference=0
      if(precedent)for(let i=0;i<couleur.length;i++)difference+=Math.abs(couleur[i]-precedent[i])
      precedent=couleur
      // Le studio HDR impose un alpha de 1. Rejouer uniquement sa dernière
      // passe sans fond après le PNG, puis restaurer le paramètre de rendu.
      let masque=couleur
      if(objectif.hdr){
        const studio=objectif.u.uStudio,valeur=studio.value
        try{
          studio.value=0
          v.rendu.render(objectif.fin,objectif.viseur)
          masque=pixels()
        }finally{studio.value=valeur}
      }
      let n=0,sx=0,sy=0,milieu=0,zone=0
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const opaque=masque[4*(y*w+x)+3]>=192
        const u=(x+.5)/w,v=(y+.5)/h
        if(opaque){n++;sx+=u;sy+=v}
        if(Math.abs(u-.5)<.05&&Math.abs(v-.5)<.05){zone++;if(opaque)milieu++}
      }
      const c=vue.camera
      rayon.setFromCamera({x:0,y:0},c)
      const choc=rayon.intersectObject(v.rame,true)[0]
      return {png:image.slice(22),oeil:c.position.toArray(),cible:vue.centre.toArray(),
        distance:c.position.distanceTo(vue.centre),champ:c.fov,orientation:c.quaternion.toArray(),
        droite:new T.Vector3().setFromMatrixColumn(c.matrixWorld,0).normalize().toArray(),
        hauteur:T.MathUtils.radToDeg(Math.asin(T.MathUtils.clamp(rayon.ray.direction.y,-1,1)))*-1,
        surface:choc?.distance??null,piece:choc?.object.name??null,
        occupation:n/(w*h),centre:milieu/zone,barycentre:n?[sx/n,sy/n]:null,
        variation:difference/(255*couleur.length)}
    }
    return {largeur:v.largeur,hauteur:v.hauteur,hdr:objectif.hdr,tactile:v.tactile,
      id:v.identifiant,point:vue.point,numero:vue.numero,cote:vue.cote}
  }
}

const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const miroir=([x,y,z])=>[x,y,-z]
function angle(a,b){
  // Les quaternions q et -q représentent la même rotation. Mesurer aussi
  // l’axe droit de l’écran, qui reste défini même au passage du zénith.
  const scalaire=a.reduce((s,v,i)=>s+v*b[i],0)
  const cos=a.length===4?Math.abs(scalaire):scalaire
  return (a.length===4?360:180)/Math.PI*Math.acos(Math.max(-1,Math.min(1,cos)))
}
function analyser(nom,images){
  const alertes=[]
  const verifier=(ok,texte)=>{if(!ok)alertes.push(texte)}
  for(const [i,f] of images.entries()){
    const p=images[i-1]??f
    f.rotation=angle(p.orientation,f.orientation)
    f.horizon=angle(p.droite,f.droite)
    f.pasMetres=distance(p.oeil,f.oeil)
    f.sautOccupation=Math.abs(f.occupation-p.occupation)
    verifier([f.rotation,f.horizon,f.pasMetres,f.distance,f.hauteur,f.champ,...f.cible].every(Number.isFinite),'Caméra invalide à '+i)
    verifier(f.occupation>0,'Aucune surface opaque à '+i)
  }
  const extreme=(cle,signe=1)=>{
    const f=images.reduce((a,b)=>signe*b[cle]>signe*a[cle]?b:a)
    return {valeur:+f[cle].toFixed(5),image:f.i,phase:f.phase}
  }
  const phases={}
  for(const phase of ['aller','zoom','retour']){
    const vues=images.filter(f=>f.phase===phase)
    const debut=phase==='aller'?vues[0]:images[vues[0].i-1],fin=vues.at(-1)
    if(phase==='zoom'){
      verifier(fin.distance<debut.distance-.01,'Zoom inactif')
      verifier(Math.abs(fin.distance-vues.at(-2).distance)<1e-6,'Butée absente')
      verifier(vues.every((v,i)=>v.distance<=(vues[i-1]??debut).distance+1e-6&&distance(v.cible,debut.cible)<1e-5),'Zoom instable')
      if(debut.surface!==null)verifier(debut.distance-fin.distance<debut.surface,'Surface traversée')
    }else{
      verifier(distance(fin.oeil,miroir(debut.oeil))<1e-5&&distance(fin.cible,miroir(debut.cible))<1e-5&&
        Math.abs(fin.champ-debut.champ)<1e-5,'Cadrage final incorrect à l’'+phase)
      verifier(vues.every(f=>f.rotation<30&&f.horizon<30),'Rotation supérieure à 30° en 40 ms pendant '+phase)
    }
    phases[phase]={premiere:vues[0].i,derniere:fin.i,distance:fin.distance,surface:fin.surface,
      centreMin:Math.min(...vues.map(f=>f.centre)),sansImpact:vues.filter(f=>f.surface===null).length}
  }
  return {nom,phases,rotation:extreme('rotation'),horizon:extreme('horizon'),hauteur:extreme('hauteur'),
    occupationMin:extreme('occupation',-1),sautOccupation:extreme('sautOccupation'),variation:extreme('variation'),alertes}
}

async function serie(p,id,cote,format){
  const [point,numero]=cas.get(id)
  const nom=[id,point,format,cote===1?'gauche':'droit'].join('-')
  const dossier=join(sortie,nom)
  await mkdir(dossier)
  const lieu=new URL('?rame='+id+'#volume',url)
  if(numero)lieu.searchParams.set('voiture',numero)
  lieu.searchParams.set('point',point)
  if(cote===-1)lieu.searchParams.set('sens','droit')
  await p.goto(lieu.href)
  await p.waitForFunction(()=>globalThis.prise?.pret)
  await p.waitForTimeout(770)
  const meta=await p.evaluate(()=>globalThis.preparerMesure())
  assert.deepEqual([meta.id,meta.point,meta.numero,meta.cote,meta.tactile],[id,point,numero,cote,format==='mobile'],nom)
  const images=[]
  const saisir=async(phase,temps=null)=>{
    const i=images.length
    const {png,...mesures}=await p.evaluate(t=>{
      if(t!==null)globalThis.prise.vue.actualiser(t)
      return globalThis.mesurer()
    },temps)
    await writeFile(join(dossier,String(i).padStart(6,'0')+'.png'),Buffer.from(png,'base64'),{flag:'wx'})
    images.push({i,ms:i*pas,phase,...mesures})
  }
  const traverser=async phase=>{
    await p.locator('#outils [data-action=miroir]').click()
    const {date,duree}=await p.evaluate(()=>{
      const m=globalThis.prise.vue.mouvement
      if(!m)throw Error('Autre côté sans mouvement')
      return {date:m.date,duree:m.duree}
    })
    assert(duree>0&&duree<=10000)
    for(let i=1;i<=Math.ceil(duree/pas);i++)await saisir(phase,date+i*pas)
    assert.equal(await p.evaluate(()=>!!globalThis.prise.vue.mouvement),false)
  }
  await saisir('aller')
  await traverser('aller')
  for(let i=0;i<35;i++){
    await p.locator('#outils [data-action=plus]').click()
    await saisir('zoom')
    if(i>0&&Math.abs(images.at(-1).distance-images.at(-2).distance)<1e-7)break
  }
  await traverser('retour')
  const bilan=analyser(nom,images)
  await json(join(dossier,'mesures.json'),{adresse:lieu.search+lieu.hash,meta,pas,bilan,images})
  bilans.push(bilan)
  erreurs.push(...bilan.alertes.map(a=>nom+' — '+a))
  console.log(nom,images.length,'PNG, rotation',bilan.rotation.valeur,'°, horizon',bilan.horizon.valeur,
    '°, occupation min',bilan.occupationMin.valeur,'à',bilan.occupationMin.image,'zoom',bilan.phases.zoom.distance.toFixed(3),'m',bilan.alertes)
}

await mkdir(sortie,{mode:0o700})
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
try{
  for(const mobile of [false,true]){
    const p=await navigateur.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:940},
      isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,reducedMotion:'no-preference'})
    p.setDefaultTimeout(45000)
    p.on('pageerror',e=>erreurs.push(e.message))
    await p.route('**/vitrine/volume.mjs',async route=>{
      const ref=await route.fetch()
      await route.fulfill({response:ref,body:(await ref.text())+'\n;('+instrumenter.toString()+')(Volume,T)'})
    })
    for(const id of choix)for(const cote of deuxCotes?[1,-1]:[1])await serie(p,id,cote,mobile?'mobile':'bureau')
    await p.close()
  }
  await json(join(sortie,'bilan.json'),{bilans,erreurs})
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
