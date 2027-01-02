const dessins = {
  paire:'<rect x="2" y="4.5" width="8" height="15" rx="1.8"/><rect x="14" y="4.5" width="8" height="15" rx="1.8"/>',
  comparaison:'<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M12 2v20M3 16l4-4 5 5M15.5 9.5h2.5m-2.5 4H20"/>',
  lecture:'<path fill="currentColor" d="M6 4v16l13-8z"/>',
  pause:'<path stroke-width="3.3" d="M8 5v14m8-14v14"/>',
  plein:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  reduire:'<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  miroir:'<path d="M4.6 9.2Q2 10.2 2 12.4c0 3 6 4.4 10 4.4s10-1.4 10-4.4q0-2.2-2.6-3.2M12 14l-2.9 2.8 2.9 2.8M8 12V6.4A1.4 1.4 0 0 1 9.4 5h5.2A1.4 1.4 0 0 1 16 6.4V12"/>',
  retour:'<path d="M20 12H4m7-7-7 7 7 7"/>',
  reset:'<path d="M4.6 6.6A9 9 0 1 1 3.1 14M4 2.8v5.5h5.5"/>',
  soleil:'<circle cx="12" cy="12" r="4.3"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
  lune:'<path d="M21 13A9 9 0 1 1 11 3a7.8 7.8 0 0 0 10 10Z"/>',
  profil:'<path d="M2 5v14m20-14v14m-17-7h14m-10-4-4 4 4 4m6-8 4 4-4 4"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',moins:'<path d="M5 12h14"/>',
  precedent:'<path d="m15 5-7 7 7 7"/>', suivant:'<path d="m9 5 7 7-7 7"/>',
  bas:'<path d="m6 9 6 6 6-6"/>',retirer:'<path d="m6 6 12 12M6 18 18 6"/>',
  portes:'<rect x="4" y="3" width="16" height="18" rx="1.7"/><path d="M12 3v18M8.2 8v4m7.6-4v4"/>',
  rails:'<path d="m4 21 5-18m11 18L15 3M6 7h12M4 12h16M2 18h20"/>',
  fil:'<path d="M5 21V3m0 2h15M5 13l10-8m3 0v7m-5 0h9M3 21h4"/>',
  bord:'<path d="M9.3 14.5h8.2c3.1 0 3.1 3.5.3 3.5H8.5a3 3 0 0 1-3-2.4L3.4 5a2 2 0 0 1 3.9-.9ZM7 21l.8-3.1M17 21l-.7-3m-2.8-8h5"/>',
  vue:'<path d="m12 2 9 5.2v9.6L12 22l-9-5.2V7.2zM3 7.2l9 5 9-5M12 12.2V22"/>',
  reglages:'<path d="M2.5 6h4m4 0h11m-19 6h11m4 0h4m-19 6h4m4 0h11"/><circle cx="8.5" cy="6" r="2"/><circle cx="15.5" cy="12" r="2"/><circle cx="8.5" cy="18" r="2"/>',
  partager:'<path d="M12 14V2m-5 5 5-5 5 5M6.5 10H4v11h16V10h-2.5"/>',
  charge:'<path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  ok:'<path d="m4 13 5 5 11-12"/>',
  loupe:'<circle cx="10.8" cy="10.8" r="7.5"/><path d="m16.1 16.1 5 5M7 10.8h7.6m-3.8-3.7v7.5"/>',
  appareil:'<path d="M2.2 8q0-1.7 1.8-1.7h3l1.7-2.8h6.6L17 6.3h3q1.8 0 1.8 1.7v10.3Q21.8 20 20 20H4q-1.8 0-1.8-1.7z"/><circle cx="12" cy="13" r="4.2"/>',
  aide:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 .4c0 2.4-2.5 1.9-2.5 4.2M12 17v-.2"/>',
  image:'<rect x="2.5" y="4" width="19" height="16" rx="2"/><circle cx="15.7" cy="9.3" r="1.6"/><path d="m3 17 5.8-6 8.4 8.5m-3.7-3.7 2.9-2.8 5 5"/>',
  film:'<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  imageMoins:'<path d="M5 5v14m14-14v14L9 12Z" stroke-linejoin="round"/>',
  imagePlus:'<path d="M19 5v14M5 5v14l10-7Z" stroke-linejoin="round"/>',
  dossier:'<path d="M3 20V4h6l2 3h10v13Z"/><path d="M3 10h18"/>'
}
export function dessin(nom,t=20) {
  return `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.66" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${dessins[nom]||''}</svg>`
}
export function orner(root=document) {
  for (const el of root.querySelectorAll('[data-icone]')) el.innerHTML=dessin(el.dataset.icone,+el.dataset.taille||20)
}
