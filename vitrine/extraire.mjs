import {ouvrirGlb,prelever} from './prelever.mjs'

self.onmessage=async({data:{rame,index}})=>{
  try{
    if(!/^[a-z0-9-]+$/.test(rame.id))throw new Error('Rame inconnue')
    const url=new URL('../glb/'+rame.id+'.glb',import.meta.url)
    const rep=await fetch(url,{mode:'same-origin',redirect:'error'})
    if(!rep.ok)throw new Error('Rame indisponible')
    const {fichier,code}=prelever(ouvrirGlb(await rep.arrayBuffer()),rame,index)
    self.postMessage({fichier,code},[fichier.buffer])
  }catch{
    self.postMessage({erreur:true})
  }finally{
    self.close()
  }
}
