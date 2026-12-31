// Outil hors ligne. Les chemins fournis par l'utilisateur sont relatifs au dossier courant.
import {readFileSync,writeFileSync,mkdirSync,unlinkSync,rmdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {ouvrirGlb,prelever,nomPiece} from '../vitrine/prelever.mjs'

const catalogue=JSON.parse(readFileSync(new URL('../vitrine/collection.json',import.meta.url)))
const aide='Usage  node forge/prelever.mjs <'+Object.keys(catalogue).join('|')+'> <M1|R01…|M2|serie> <sortie>'
function lancer(args) {
  const [id,choix,nom]=args
  if(args.length!==3||!Object.hasOwn(catalogue,id)||!nom)throw new Error(aide)
  const spec=catalogue[id]
  const serie=/^s[ée]rie$/i.test(choix)
  const codes=Array.from({length:spec.cars+2},(_,i)=>nomPiece(spec,i))
  const index=codes.indexOf(choix.toUpperCase())
  if(!serie&&index===-1)throw new Error('Choisir '+codes.join(', ')+' ou serie')
  if(!serie&&!/\.glb$/i.test(nom))throw new Error('La destination doit finir par .glb')
  const modele=ouvrirGlb(readFileSync(new URL('../glb/'+id+'.glb',import.meta.url)))
  const chemin=resolve(nom)
  if(!serie) {
    const {fichier,code}=prelever(modele,spec,index)
    writeFileSync(chemin,fichier,{flag:'wx'})
    console.log(spec.name,code,'·',nom)
    return
  }
  mkdirSync(chemin)
  const crees=[]
  const ecrire=(nom,data)=>{
    const cible=join(chemin,nom)
    writeFileSync(cible,data,{flag:'wx'})
    crees.push(cible)
  }
  try {
    const elements=codes.map((code,i)=>{
      const {fichier,origine}=prelever(modele,spec,i,'série')
      const nom=id+'-'+code+'.glb'
      ecrire(nom,fichier)
      return {code,fichier:nom,translation:[origine,0,0]}
    })
    const plan={rame:id,numero:spec.number,unite:'m',verticale:'+Y',elements}
    ecrire('assemblage.json',JSON.stringify(plan,null,2)+'\n')
    console.log(spec.name,'·',elements.length,'éléments et assemblage.json dans',nom)
  } catch(e) {
    for(const f of crees)try{unlinkSync(f)}catch{}
    try{rmdirSync(chemin)}catch{}
    throw e
  }
}

try{lancer(process.argv.slice(2))}
catch(e) {
  console.error(e.code==='EEXIST'?'La destination existe déjà. Choisir un autre nom.':e.message)
  process.exitCode=1
}
