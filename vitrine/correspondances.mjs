// Les 13 tirages par lumière ne sont pas tous à l'étage. Le carré de
// chaque classe est photographié en bas. Au Bistro, distinguer la
// mezzanine et la table des vitrines du libre-service.
export function depuisTirage(rame,cle){
  const bas=rame.decks===2?'salon-bas-':'salon-'
  const m=rame.id==='m'
  return ({
    'bord-premiere':['salon-1',0],'bord-carre':[bas+'1',1],
    'bord-fenetre':['salon-1',2],'bord-seconde':['salon-2',0],
    'bord-table':[bas+'2',1],'bord-bagages':['salon-2',4],
    'bord-porte':['salon-2',3],'bord-bar':['bar',m?6:0],
    'bord-comptoir':['bar',m?0:1],'bord-cafe':['bar',3],
    'bord-pause':['bar',m?7:2],'bord-conduite':['poste',1],
    'bord-poste':['poste',0]
  })[cle]
}

// Si la 3D manque, montrer un tirage de cet espace et de cette ambiance.
// Pour un fauteuil isolé, prendre le salon de sa classe. Le titre reste
// celui du tirage retenu, même quand son angle diffère de la caméra.
export function tirageProche(rame,espace,vue,soir){
  if(!espace)return null
  let lieu=espace,angle=vue
  if(espace.startsWith('fauteuil-')){
    lieu='salon-'+espace.at(-1)
    angle=lieu==='salon-1'?2:0
  }
  const niveau=soir?'soir':'jour'
  const disponibles=rame.images.filter(p=>p.amb===niveau&&depuisTirage(rame,p.cle)?.[0]===lieu)
  const exact=disponibles.find(p=>depuisTirage(rame,p.cle)[1]===angle)
  if(exact)return exact
  let cle
  if(lieu==='poste'){
    const seuil=angle===4&&rame.id!=='duplex'||angle===3&&rame.id==='m'
    cle=seuil?'poste':'conduite'
  }
  if(lieu==='bar'){
    if(rame.id==='m')cle=angle===11?'cafe':angle>=2?'comptoir':'bar'
    else if(rame.id==='duplex')cle='pause'
    else if(rame.id==='oceane')cle=angle===5?'pause':'bar'
    else cle=angle===6?'pause':'bar'
  }
  if(lieu==='salon-1')cle=angle===7?'premiere':'fenetre'
  if(lieu==='salon-2')cle='seconde'
  return disponibles.find(p=>p.cle==='bord-'+cle)||disponibles[0]||null
}
