// Recette Chrome de l'export depuis Fichiers. Aucun téléchargement conservé.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFile,mkdir} from 'node:fs/promises'
import {ouvrirGlb,nomPiece} from '../vitrine/prelever.mjs'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [url='http://127.0.0.1:8000/',dossier]=process.argv.slice(2)
const base=new URL(url)
const rames=JSON.parse(await readFile(new URL('../vitrine/collection.json',import.meta.url)))
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
try {
  if(dossier)await mkdir(dossier,{recursive:true})
  const erreurs=[]
  for(const [width,height,id,index] of [[1440,900,'m',3],[320,667,'duplex',4],[390,844,'atlantique',1],
      [844,390,'reseau',9],[1024,768,'oceane',0]]){
    const s=rames[id],code=nomPiece(s,index)
    const p=await navigateur.newPage({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true,hasTouch:width<900})
    p.on('pageerror',e=>erreurs.push(e.message))
    const modele=new URL('glb/'+id+'.glb',base).href
    const demandes=[]
    p.on('request',r=>{if(r.url().includes('.glb'))demandes.push(r.url())})
    await p.goto(new URL('?rame='+id+'#fichiers',base).href,{waitUntil:'domcontentloaded'})
    const choix=p.locator('#f-piece'),bouton=p.locator('#f-extraire')
    await choix.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    assert.equal(await choix.locator('option').count(),s.cars+2)
    assert.match(await p.locator('#f-archive').getAttribute('href'),/releases\/download\/v\d+\.\d+\/tgv-3d\.zip$/)
    for(let i=0;i<s.cars+2;i++){
      await choix.selectOption(String(i))
      const ligne=await p.locator('#f-contenu-piece').innerText()
      assert.equal(ligne.includes('Portes et marchepieds'),!!s.caisses[i-1]?.porte)
      const lien=new URL(await p.locator('#f-voir-piece').getAttribute('href'),base)
      assert.equal(lien.searchParams.get('rame'),id)
      assert.equal(lien.searchParams.get('voiture'),String(i))
      assert.equal(lien.hash,'#volume')
    }
    await choix.selectOption(String(index))
    assert.equal(demandes.length,0,'Le choix seul ne doit pas télécharger la rame')
    if(id==='m'){
      // Annuler un calcul dès le clic, puis vérifier que son résultat
      // n'est pas proposé comme s'il appartenait à la sélection suivante.
      await p.evaluate(()=>{
        document.querySelector('#f-extraire').click()
        const el=document.querySelector('#f-piece')
        el.value='2'
        el.dispatchEvent(new Event('change'))
      })
      assert.ok(await p.locator('#f-enregistrer').isHidden())
      assert.ok(await bouton.isEnabled())
      await choix.selectOption(String(index))
    }
    async function sauvegarder(cible) {
      const [d]=await Promise.all([p.waitForEvent('download'),cible.click()])
      assert.equal(d.suggestedFilename(),id+'-'+code+'.glb')
      assert.equal(await d.failure(),null)
      const b=await readFile(await d.path())
      await d.delete()
      return b
    }
    const a=await sauvegarder(bouton)
    const gl=ouvrirGlb(a).gl
    assert.deepEqual([gl.nodes[0].name,gl.nodes[0].extras.rame],[code,id])
    assert.equal(gl.animations?.[0]?.channels.length??0,s.caisses[index-1]?.porte?4:0)
    assert.ok(demandes.includes(modele))
    const n=demandes.length
    const lien=p.locator('#f-enregistrer')
    assert.ok(await lien.isVisible())
    const b=await sauvegarder(lien)
    assert.ok(a.equals(b))
    assert.equal(demandes.length,n)
    // Charger l'objet du lien dans le même lecteur glTF que la scène 3D.
    const infos=await p.evaluate(async()=>{
      const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
      const {Box3}=await import('three')
      const glb=await new GLTFLoader().loadAsync(document.querySelector('#f-enregistrer').href)
      glb.scene.updateMatrixWorld(true)
      const boite=new Box3().setFromObject(glb.scene,true)
      return [boite.min.x,boite.max.x,boite.min.y,glb.animations[0]?.duration??0]
    })
    assert.ok(Math.abs(infos[0])<3&&Math.abs(infos[1]-(s.caisses[index-1]?.length??s.power))<3,infos.join())
    assert.ok(Math.abs(infos[2]+.026)<.012,infos.join())
    assert.equal(infos[3],s.caisses[index-1]?.porte?12:0)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await p.locator('.f-pieces').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    if(dossier)await p.screenshot({path:resolve(dossier,'export-'+width+'.png')})
    await choix.selectOption(String(index?0:1))
    assert.ok(await lien.isHidden())
    await choix.selectOption(String(index))
    await p.locator('#f-voir-piece').click()
    await p.waitForFunction(([id,pose])=>{
      const c=document.querySelector('#plateau canvas')?.dataset
      return document.querySelector('#plateau')?.dataset.modele===id&&c?.mouvement==='non'&&c.pose===pose
    },[id,s.caisses[index-1]?'voiture':'depart'],{timeout:60000})
    assert.equal(Number(new URL(p.url()).searchParams.get('voiture')),index)
    if(dossier)await p.screenshot({path:resolve(dossier,'apercu-'+width+'.png')})
    await p.locator('#navigation a[href="#fichiers"]').click()
    await p.locator('#f-piece').waitFor()
    assert.equal(await choix.inputValue(),String(index),'Sélection depuis le volume')
    await p.reload({waitUntil:'domcontentloaded'})
    assert.equal(await choix.inputValue(),String(index),'Sélection après rechargement')
    await p.close()
    console.log(id,code,width+' × '+height,a.length,'octets, contrôle GLTFLoader et aperçu OK')
  }
  assert.deepEqual(erreurs,[])
} finally {await navigateur.close()}
