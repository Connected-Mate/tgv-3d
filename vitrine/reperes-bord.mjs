// Une photographie de l'espace représenté, dans la même série et au même niveau.
// Une vue de la maquette peut avoir été prise d'un autre point de la voiture.
const etages = {
  duplex: {'salon-1':1,'salon-bas-2':2,'salon-bas-1':3,'salon-2':4,bar:5},
  atlantique: {'salon-1':1,'salon-2':2,bar:3},
  reseau: {'salon-1':1,'salon-2':2,bar:4},
  oceane: {'salon-1':4}
}
export function etudeAProximite(id,espace,vue=0){
  let n=etages[id]?.[espace]
  if(id==='reseau'&&espace==='bar'&&vue>=4)n=5
  if(id==='reseau'&&espace==='salon-1'&&(vue===1||vue===2))n=3
  if(id==='oceane'&&espace==='salon-1'){
    if(vue===1)n=2
    if(vue===2)n=1
    if(vue===5||vue===6)n=3
  }
  return Number.isInteger(n) ? id+'-interieur-'+n : ''
}

export function documentsDeBord({name,number},espace){
  if(espace!=='bar'&&espace!=='poste')return ''
  const serie=name.replace(/^TGV /,'').toLowerCase()
  const ancre=encodeURIComponent('tgv-'+serie+'-'+number)
  return 'https://github.com/Connected-Mate/tgv-3d/blob/main/forge/BARS-ET-CABINES.md#'+ancre
}
