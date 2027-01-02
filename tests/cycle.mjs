// Exporte les images successives du vrai moteur de la vitrine à un pas de 40 ms.
// node tests/cycle.mjs http://127.0.0.1:8000/ dossier-neuf [m,oceane,...] [--voiture=4] [--deux-cotes]
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {link,mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [url,sortie,...args]=process.argv.slice(2)
const deuxCotes=args.at(-1)==='--deux-cotes'
if(deuxCotes)args.pop()
const numero=args.at(-1)?.startsWith('--voiture=')?Number(args.pop().slice('--voiture='.length)):null
if(numero!==null)assert.ok(Number.isInteger(numero)&&numero>=1&&numero<=10,'Numéro de voiture incorrect')
assert.ok(args.length<=1,'Liste de rames attendue avant les options')
const [choix='m,atlantique,oceane,duplex,reseau']=args
assert.ok(sortie&&['127.0.0.1','localhost','[::1]'].includes(new URL(url).hostname))
await mkdir(sortie,{mode:0o700})
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
const erreurs=[]
try{
  const p=await navigateur.newPage({viewport:{width:1280,height:940},reducedMotion:'no-preference'})
  p.setDefaultTimeout(45000)
  p.on('pageerror',e=>erreurs.push(e.message))
  // La classe reste privée à l’application. Le banc de mesure obtient sa
  // référence dans le navigateur de test et avance l’horloge explicitement.
  await p.route('**/vitrine/volume.mjs',async route=>{
    const ref=await route.fetch()
    const ajout=`
    const insertion=Volume.prototype.installer
    Volume.prototype.installer=function(...a){
      globalThis.prise=this
      return insertion.apply(this,a)
    }`
    await route.fulfill({response:ref,body:(await ref.text())+ajout})
  })
  for(const id of choix.split(','))for(const cote of deuxCotes?[1,-1]:[1]){
    assert(['m','oceane','duplex','reseau','atlantique'].includes(id))
    const nom=deuxCotes?id+(cote===1?'-gauche':'-droit'):id
    const dossier=join(sortie,nom)
    await mkdir(dossier)
    const nuit=['duplex','reseau'].includes(id)
    const voiture=numero??(cote===1?1:id==='m'?3:5)
    const adresse=new URL('?rame='+id+'&voiture='+voiture+'&point=porte#volume',url)
    if(cote===-1)adresse.searchParams.set('sens','droit')
    if(nuit)adresse.searchParams.set('ambiance','nuit')
    await p.goto(adresse.href)
    await p.waitForFunction(()=>globalThis.prise?.pret)
    await p.waitForTimeout(770)
    const nombre=await p.evaluate(({id,voiture,cote})=>{
      const v=globalThis.prise
      cancelAnimationFrame(v.trame)
      v.demande=()=>{}
      v.dpr=1
      if(v.identifiant!==id||v.vue.point!=='porte'||v.vue.numero!==voiture||v.vue.cote!==cote)
        throw new Error('Cadrage incorrect pour '+location.search)
      // Garder les positions réelles avant toute commande, y compris les marchepieds.
      const pistes=v.pistes.map(({noeud,cote,numero})=>({noeud,cote,numero,ferme:noeud.position.clone()}))
      for(const c of [1,-1])if(!pistes.some(p=>p.cote===c&&p.numero===voiture&&p.noeud.name.startsWith('Porte_')))
        throw new Error('Porte absente pour '+location.search)
      globalThis.verifierPortes=i=>{
        const t=Math.min(i,150-i,60)*.04
        if(v.heures[-cote]!==0||!(Math.abs(v.heures[cote]-t)<=1e-5))
          throw new Error('Désynchronisation à la vue '+i+' pour '+location.search)
        for(const p of pistes){
          const fixe=p.noeud.position.equals(p.ferme)
          if((p.cote!==cote||t===0)&&!fixe)
            throw new Error(p.noeud.name+' hors position fermée à la vue '+i)
          if(i===60&&p.cote===cote&&fixe)throw new Error(p.noeud.name+' immobile à pleine ouverture')
        }
      }
      v.tracer()
      v.ouvrir(true,cote)
      return v.pistes.length
    },{id,voiture,cote})
    const sha=[],uniques=new Map()
    for(let i=0;i<=150;i++){
      const data=await p.evaluate(({i,cote})=>{
        const v=globalThis.prise
        if(i===91)v.ouvrir(false,cote)
        if(i>0)v.mouvement(.04)
        globalThis.verifierPortes(i)
        if(!v.tracer())throw new Error('Rendu impossible à la vue '+i)
        const image=v.canvas.toDataURL('image/png')
        if(!image.startsWith('data:image/png;base64,'))throw new Error('Dessin perdu')
        return image.substring(22)
      },{i,cote})
      const png=Buffer.from(data,'base64')
      const empreinte=createHash('sha256').update(png).digest('hex')
      sha.push(empreinte)
      const fichier=join(dossier,String(i).padStart(6,'0')+'.png')
      // Chaque image est rendue. Dans le dossier jetable du contrôle léger,
      // seules les captures identiques peuvent partager des blocs sur disque.
      if(process.env.TGV_CYCLE_LIENS==='1'&&uniques.has(empreinte)){
        try{await link(uniques.get(empreinte),fichier);continue}
        catch(e){if(!['EXDEV','EPERM','EACCES','EMLINK','EOPNOTSUPP','ENOSYS'].includes(e.code))throw e}
      }
      await writeFile(fichier,png,{flag:'wx'})
      uniques.set(empreinte,fichier)
    }
    assert.equal(sha[0],sha[150],'La fermeture diffère du départ')
    assert.equal(new Set(sha.slice(60,91)).size,1,'Instabilité de la porte ouverte')
    assert.notEqual(sha[0],sha[60],'Mouvement absent')
    const symetries=sha.slice(0,61).filter((x,i)=>x===sha[150-i]).length
    if(deuxCotes)assert.equal(symetries,61,nom+' — ouverture et fermeture différentes')
    console.log(nom,nombre,'pistes, 151 vues,',symetries,'paires ouverture et fermeture identiques sur 61')
  }
  assert.deepEqual(erreurs,[])
} finally{await navigateur.close()}
