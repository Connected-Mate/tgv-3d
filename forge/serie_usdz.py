#!/usr/bin/env python3
"""Production séquentielle des paquets 3D depuis les GLB de la collection."""
import os
for k in ('PXR_WORK_THREAD_LIMIT','OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','VECLIB_MAXIMUM_THREADS'):
    os.environ.setdefault(k,'2')
import sys, subprocess, argparse
from pathlib import Path
from modele import FAMILLES, HISTORIQUES, LONGUEURS

def executer():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--glb',type=Path,required=True)
    p.add_argument('--sortie',type=Path,required=True)
    p.add_argument('--seulement',nargs='+',help='noms de maquettes, sans extension')
    p.add_argument('--verifier', action='store_true',help='nécessite les outils USD d’Apple')
    p.add_argument('--controle-seul',action='store_true')
    a=p.parse_args()
    base=Path(__file__).parent
    # La flotte Blender est en Z haut. Son axe Y devient −Z en USDZ.
    trains=['m','duplex','oceane','atlantique','reseau']
    cibles={f.stem:[f] for f in sorted(a.glb.glob('*.glb'))}
    cibles['flotte']=[a.glb/(k+'.glb') for k in trains]
    if set(cibles)-{'flotte'} == set(HISTORIQUES):
        del cibles['flotte']
    if a.seulement:
        cibles={k:cibles[k] for k in a.seulement}
    for nom,fichiers in cibles.items():
        dest=a.sortie/(nom+'.usdz')
        print(nom,flush=True)
        if not a.controle_seul:
            subprocess.run([sys.executable,'-B',base/'usdz.py',*fichiers,'--out',dest],check=True)
        if a.verifier or a.controle_seul:
            extra=[]
            if nom in FAMILLES+HISTORIQUES:
                # La longueur conventionnelle est mesurée sur les caisses.
                # La pige des 1N et les joncs des 2N dépassent la face avant.
                saillies={'m':.00072,'atlantique':.187976,'reseau':.187976,'patrick':.187976,'argent':.187976,'duplex':.026,'oceane':.026}
                portes={'m':18,'atlantique':20,'reseau':16,'patrick':16,'argent':20,'duplex':14,'oceane':14}
                extra=['--longueur',str(LONGUEURS[nom]+saillies[nom]),'--tolerance','.002',
                       '--portes',str(portes[nom])]
            subprocess.run([sys.executable,'-B',base/'controle_usdz.py',dest,*extra],check=True)
            if nom in trains or nom in HISTORIQUES:
                subprocess.run([sys.executable,'-B',base/'controle_matite.py',fichiers[0],dest],check=True)
        print('OK',nom,flush=True)
if __name__=='__main__':executer()
