import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {etudes} from '../vitrine/etudes/serie.mjs'
import {etudeAProximite,documentsDeBord} from '../vitrine/reperes-bord.mjs'
const lire = nom=>readFileSync(new URL('../'+nom,import.meta.url),'utf8')
const rames=JSON.parse(lire('vitrine/collection.json'))
const vues=JSON.parse(lire('vitrine/objectifs.json'))
const guide=lire('forge/BARS-ET-CABINES.md')

test('Une photo du même espace ou les sources du bon bar et de la bonne cabine',()=>{
  const trouves=new Set()
  for(const [lieu,liste] of Object.entries(vues)){
    const id=lieu.split('-')[0],espace=lieu.slice(id.length+1)
    const docs=documentsDeBord(rames[id],espace)
    if(espace==='bar'||espace==='poste'){
      const url=new URL(docs)
      assert.equal(url.origin,'https://github.com')
      assert.equal(url.pathname,'/Connected-Mate/tgv-3d/blob/main/forge/BARS-ET-CABINES.md')
      const ancre=decodeURIComponent(url.hash.slice(1))
      const titres=Array.from(guide.matchAll(/^## (.+)$/gm),m=>m[1].toLowerCase().replaceAll(' ','-'))
      assert.ok(titres.includes(ancre),docs)
    }else assert.equal(docs,'')
    liste.forEach((v,i)=>{
      const cle=etudeAProximite(id,espace,i)
      if(!cle)return
      assert.ok(etudes[id].some(e=>e.id===cle),lieu+' / '+v.nom)
      assert.ok(cle.startsWith(id+'-interieur-'))
      assert.ok(espace==='bar'||espace.startsWith('salon-'))
      trouves.add(cle)
    })
  }
  const interieur=Object.values(etudes).flat().map(x=>x.id).filter(k=>k.includes('-interieur-'))
  assert.equal(interieur.length,17)
  assert.deepEqual(trouves,new Set(interieur))
})

test('Les deux points du bar Lacroix et les quatre salles du Duplex restent distincts',()=>{
  assert.equal(etudeAProximite('reseau','bar',0),'reseau-interieur-4')
  assert.equal(etudeAProximite('reseau','bar',5),'reseau-interieur-5')
  assert.equal(etudeAProximite('atlantique','bar',0),'atlantique-interieur-3')
  assert.equal(etudeAProximite('m','bar'),'')
  assert.equal(etudeAProximite('oceane','bar'),'')
  assert.equal(etudeAProximite('oceane','salon-bas-1'),'')
  for(const [i,s] of ['salon-1','salon-bas-2','salon-bas-1','salon-2','bar'].entries())
    assert.equal(etudeAProximite('duplex',s),'duplex-interieur-'+(i+1))
})
