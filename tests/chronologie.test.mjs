// node --test tests/chronologie.test.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {anciennes,etapes,mondes,disponible,rameHistorique,lireStudio,
        adresseStudio,suivant,lienRame,lectureChronologie} from '../vitrine/studio/chronologie.mjs'

const collection=JSON.parse(readFileSync(new URL('../vitrine/collection.json',import.meta.url)))
const inoui=['trio','m','duplex','atlantique','oceane','reseau']
const histoire=['patrick','argent','reseau','duplex','oceane','atlantique','m']
const racine='https://connected-mate.github.io/tgv-3d/'
const lire=q=>lireStudio(new URLSearchParams(q))

test('Les deux livrées anciennes restent réservées à la frise',()=>{
  assert.deepEqual(Object.keys(collection).sort(),inoui.slice(1).sort())
  assert.deepEqual(anciennes,['patrick','argent'])
  assert.deepEqual(etapes.map(e=>e.id),histoire)
  assert.deepEqual(etapes.map(e=>e.annee),[1981,1989,1992,1996,2016,2021,2026])
  for(const e of etapes){
    assert.equal(new URL(e.source).protocol,'https:')
    assert(e.nom&&e.texte)
  }
  for(const id of [...inoui,...anciennes,'absent','constructor','__proto__']){
    assert.equal(disponible('inoui',id),inoui.includes(id))
    assert.equal(disponible('historique',id),histoire.includes(id))
    assert.equal(disponible('absent',id),false)
  }
})

test('Patrick et la 361 ont la bonne longueur sans reprendre les photos et salons INOUI',()=>{
  for(const [id,number,series,cars,length,base] of [
    ['patrick','01','TGV Sud-Est',8,200.19,'reseau'],
    ['argent','361','TGV Atlantique',10,237.59,'atlantique']]){
    const rame=rameHistorique(id,collection)
    assert.equal(rame.id,id)
    assert.equal(rame.series,series)
    assert.equal(rame.number,number)
    assert.equal(rame.decks,1)
    assert.equal(rame.length,length)
    assert.equal(rame.cars,cars)
    assert.equal(rame.caisses.length,cars)
    for(const [i,c] of rame.caisses.entries()){
      if(i!==3)assert.deepEqual(c,collection[base].caisses[i])
      else assert(Math.abs(c.porte-97.165)<1e-8)
    }
    assert.equal(collection.reseau.caisses[3].porte,84.325)
    assert.notEqual(rame.caisses[0],collection[base].caisses[0])
    assert.deepEqual(rame.images,[])
    for(const page of ['volume','photos','fichiers'])
      assert.equal(lienRame(id,page),'?mode=historique&modele='+id+'#patrimoine')
    for(const monde of mondes){
      const bar=new URL(lienRame(id,'bord',monde),racine)
      assert.equal(bar.pathname,new URL('histoire/'+(id==='patrick'?'patrick':'atlantique')+'/bar/',racine).pathname)
      assert.equal(bar.searchParams.get('decor'),monde==='studio'?null:monde)
      const fiche=new URL(lienRame(id,'volume',monde),racine)
      assert.equal(fiche.hash,'#patrimoine')
      assert.deepEqual(lireStudio(fiche.searchParams),{mode:'historique',id,monde})
    }
  }
  for(const id of [...inoui,'absent'])assert.equal(rameHistorique(id,collection),null)
  assert.equal(lienRame('trio','volume'),'?rame=m#volume')
  assert.equal(lienRame('atlantique','bord'),'?rame=atlantique&espace=salon-1#volume')
})

test('Une adresse incomplète garde le point de départ de sa collection',()=>{
  const trio={mode:'inoui',id:'trio',monde:'studio'}
  const debut={mode:'historique',id:'patrick',monde:'studio'}
  assert.deepEqual(lire(''),trio)
  assert.deepEqual(lire('modele=patrick'),trio)
  assert.deepEqual(lire('mode=inoui&modele=argent'),trio)
  assert.deepEqual(lire('mode=absent&modele=__proto__'),trio)
  assert.deepEqual(lire('mode=historique'),debut)
  assert.deepEqual(lire('mode=historique&modele=trio&decor=absent'),debut)
  assert.deepEqual(lire('decor=foret'),{mode:'inoui',id:'m',monde:'foret'})
  assert.deepEqual(lire('mode=historique&decor=alpes'),{...debut,monde:'alpes'})
  assert.equal(adresseStudio(racine,trio).href,racine)
  assert.equal(adresseStudio(racine,debut).href,racine+'?mode=historique&modele=patrick#studio')
})

test('Les liens partagés retrouvent la collection, la rame et le décor, même après un changement de mode',()=>{
  const avant=racine+'?mode=historique&modele=argent&decor=foret&regie=1#studio'
  for(const [mode,liste] of [['inoui',inoui],['historique',histoire]]){
    for(const id of liste)for(const monde of mondes){
      if(id==='trio'&&monde!=='studio')continue
      const etat={mode,id,monde}
      const u=adresseStudio(avant,etat)
      assert.equal(u.hash,'#studio')
      assert.equal(u.searchParams.get('regie'),'1')
      assert.equal(u.searchParams.get('mode'),mode==='historique'?mode:null)
      assert.equal(u.searchParams.get('modele'),id==='trio'?null:id)
      assert.equal(u.searchParams.get('decor'),monde==='studio'?null:monde)
      assert.deepEqual(lireStudio(u.searchParams),etat)
      assert.equal(adresseStudio(u.href,etat).href,u.href)
    }
  }
})

test('Les flèches parcourent INOUI en boucle et s’arrêtent aux deux extrémités de la frise',()=>{
  for(const pas of [-1,1]){
    for(const [i,id] of inoui.entries())
      assert.equal(suivant({mode:'inoui',id},pas),inoui[(i+pas+inoui.length)%inoui.length])
    for(const [i,id] of histoire.entries())
      assert.equal(suivant({mode:'historique',id},pas),histoire[i+pas])
  }
})

test('La lecture respecte les chargements, la pause et la dernière rame',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const demande=[],etats=[]
  const lecture=lectureChronologie(id=>demande.push(id),etat=>etats.push(etat))
  lecture.montrer('patrick')
  t.mock.timers.tick(10000)
  assert.deepEqual(demande,[])
  lecture.basculer('patrick')
  t.mock.timers.tick(4999)
  assert.deepEqual(demande,[])
  t.mock.timers.tick(1)
  assert.deepEqual(demande,['argent'])
  t.mock.timers.tick(30000)
  assert.deepEqual(demande,['argent'])
  lecture.montrer('argent')
  t.mock.timers.tick(4999)
  lecture.pause()
  t.mock.timers.tick(5000)
  assert.deepEqual(demande,['argent'])
  lecture.basculer('atlantique')
  t.mock.timers.tick(5000)
  lecture.montrer('m')
  t.mock.timers.tick(10000)
  assert.deepEqual(demande,['argent','m'])
  assert.deepEqual(etats,[true,false,true,false])
  lecture.basculer('m')
  assert.deepEqual(demande,['argent','m','patrick'])
  lecture.basculer('patrick')
  assert.deepEqual(etats,[true,false,true,false,true,false])
})
