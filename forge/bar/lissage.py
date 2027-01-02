"""Réduction du bruit dans le domaine linéaire. Open Image Denoise 2, filtre RT en HDR."""

from ctypes import CDLL, POINTER, byref, c_bool, c_char_p, c_int, c_size_t, c_void_p
from pathlib import Path

import numpy as np


def lisser(table, bibliotheque, coeurs=2):
    if not (table.ndim == 3 and table.shape[2] == 3 and table.dtype == np.float32):
        raise ValueError(table.shape)
    entree = np.ascontiguousarray(table)
    sortie = np.empty_like(entree)
    rt = CDLL(str(Path(bibliotheque).resolve(strict=True)))

    def appeler(nom, retour, *arguments):
        commande = getattr(rt, "oidn" + nom)
        commande.argtypes = arguments
        commande.restype = retour
        return commande

    objet = c_void_p
    texte = c_char_p
    entree_cpu = 1
    format_rgb_f32 = 3
    nouveau = appeler("NewDevice", objet, c_int)
    verifier = appeler("GetDeviceError", c_int, objet, POINTER(texte))
    entier = appeler("SetDeviceInt", None, objet, texte, c_int)
    preparer = appeler("CommitDevice", None, objet)
    supprimer = appeler("ReleaseDevice", None, objet)
    filtre = appeler("NewFilter", objet, objet, texte)
    affecter = appeler(
        "SetSharedFilterImage",
        None,
        objet,
        texte,
        objet,
        c_int,
        c_size_t,
        c_size_t,
        c_size_t,
        c_size_t,
        c_size_t,
    )
    choisir = appeler("SetFilterBool", None, objet, texte, c_bool)
    valider = appeler("CommitFilter", None, objet)
    executer = appeler("ExecuteFilter", None, objet)
    fermer = appeler("ReleaseFilter", None, objet)
    systeme = nouveau(entree_cpu)

    def controle():
        diagnostic = c_char_p()
        if verifier(systeme, byref(diagnostic)):
            raise RuntimeError(diagnostic.value)

    controle()
    if not systeme:
        raise RuntimeError("Processeur non disponible")
    try:
        entier(systeme, b"numThreads", coeurs)
        preparer(systeme)
        controle()
        f = filtre(systeme, b"RT")
        controle()
        if not f:
            raise RuntimeError("Filtre absent")
        try:
            for nom, m in [(b"color", entree), (b"output", sortie)]:
                h, w, _ = m.shape
                assert m.strides == (12 * w, 12, 4)
                affecter(f, nom, m.ctypes.data, format_rgb_f32, w, h, 0, 12, 12 * w)
            choisir(f, b"hdr", True)
            valider(f)
            controle()
            executer(f)
            controle()
        finally:
            fermer(f)
    finally:
        supprimer(systeme)
    if not np.isfinite(sortie).all():
        raise RuntimeError("Filtrage invalide")
    return sortie
