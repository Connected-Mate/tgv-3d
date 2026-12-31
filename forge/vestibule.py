"""Palier traversant, en mètres dans le monde GLB. Une primitive par finition.

La cote des accès vient de la paire d'ouvrants. Le détail intérieur est une
évocation, à partir des ambiances de la collection, des photographies Lacroix
et de la porte vitrée Océane (refs/tgv-oceane-luggage-large.jpg). Les portes
de salle sont fixes. Les rames à étage montrent le départ de l'escalier.
Les faces de parement s'utilisent avec doubleSided = true.
"""
from math import cos, sin, pi
import numpy as np
from decouper import profondeur_sas


# Parement, sous-bassement, sol, prise de main, lumière.
_TEINTES = {
    'm':          ('E3DED2', '8C1839', '763343', '292636', 'FFF1D8'),
    'duplex':     ('C5C6C1', '486071', '44525D', 'DBAC42', 'FFEDD0'),
    'oceane':     ('D5CFC6', 'AB263D', '514D4B', 'C4C9CA', 'FFF0D7'),
    'reseau':     ('C8C5BC', '533247', '443C42', 'DD9C38', 'FFE4BA'),
    'atlantique': ('CAC6BF', '503649', '4A4547', 'C2B49F', 'FFE7C4'),
}


class _Atelier:
    def __init__(self, origine):
        self.origine = origine
        self.lots = {}

    def surface(self, mat, points, normales, faces):
        p, n, f = self.lots.setdefault(mat, ([], [], []))
        k = len(p)
        p.extend(points)
        n.extend(normales)
        f.extend((a+k, b+k, c+k) for a,b,c in faces)

    def plan(self, mat, points, normale):
        self.surface(mat, points, [normale]*len(points),
                     ((0, i, i+1) for i in range(1, len(points)-1)))

    def plaque(self, mat, axe, cote, a, b, c, d, sens):
        """Les deux axes dans le plan suivent l'ordre cyclique XYZ."""
        a,b = min(a,b), max(a,b)
        c,d = min(c,d), max(c,d)
        p = [(cote,a,c),(cote,b,c),(cote,b,d),(cote,a,d)]
        if sens < 0:
            p.reverse()
        points = [v[-axe:] + v[:-axe] for v in p]
        n = [0,0,0]
        n[axe] = sens
        self.plan(mat, points, n)

    def bloc(self, mat, x1,x2, y1,y2, z1,z2):
        axes = [(x1,x2),(y1,y2),(z1,z2)]
        for i, paire in enumerate(axes):
            for d, s in zip(sorted(paire), (-1,1)):
                self.plaque(mat, i, d, *axes[(i+1)%3], *axes[(i+2)%3], s)

    def tube(self, mat, chemin, z, rayon, segments=10):
        """Balayage XY. Chaque station donne x, y et l'angle de la tangente."""
        sommets, normales, triangles = [], [], []
        for i,(x,y,t) in enumerate(chemin):
            for j in range(segments):
                a = 2*pi*j / segments
                u,v,w = -sin(t)*cos(a), cos(t)*cos(a), sin(a)
                normales.append((u,v,w))
                sommets.append((x+rayon*u, y+rayon*v, z+rayon*w))
                if i:
                    l = i*segments
                    b, c = l+j, l+(j+1)%segments
                    triangles.extend([(b-segments, c-segments, b), (b,c-segments,c)])
        self.surface(mat, sommets, normales, triangles)

    def livrer(self, palette):
        for mat,(p,n,f) in self.lots.items():
            nom, couleur, metal, rugosite, emission = palette[mat]
            yield dict(nom=nom, couleur=couleur, metal=metal, rugosite=rugosite,
                       emission=emission, positions=np.asarray(np.asarray(p)+self.origine, '<f4'),
                       normales=np.asarray(n,'<f4'), triangles=np.asarray(f,'<u4'))


def vestibule(portes):
    """Deux portes opposées de la même voiture, dans un ordre quelconque."""
    a,b = sorted(portes, key=lambda p:p['cote'])
    if (a['cote'], b['cote']) != (-1,1) or any(a[k]!=b[k] for k in ('rame','voiture','x')):
        raise ValueError("Paire d'ouvrants opposés attendue")
    rame = a['rame']
    simple = rame in ('reseau','atlantique')
    horizon = rame == 'm'
    peau, soubassement, sol, main, lumiere = _TEINTES[rame]
    palette = {
        'p': ('Palier · stratifié',peau,.06,.47,.035),
        'c': ('Palier · plinthes laquées',soubassement,.12,.34,.016),
        's': ('Palier · sol antidérapant',sol,.02,.78,.012),
        'r': ('Palier · mains courantes',main,.58 if rame in ('oceane','atlantique') else .24,.27,.025),
        'i': ('Palier · inox brossé','BEC4C4',.76,.29,.018),
        'j': ('Palier · joints et feuillures','1F232A',.06,.53,.0),
        'v': ('Palier · verre fumé','33464E',.38,.16,.029),
        'l': ('Palier · diffuseurs',lumiere,.02,.31,1.65),
        'b': ('Palier · sérigraphie','F3ECD9',.04,.39,.11),
        'a': ('Palier · alarme','C82835',.12,.34,.06),
        't': ('Palier · voyant ouverture','76FFAB',.12,.32,1.25)
    }
    demi = min(p['largeur'] for p in (a,b))*.5
    seuil = max(max(p['bas'],p['seuil']) for p in (a,b))+.012
    h = min(p['haut'] for p in (a,b))-.045-seuil
    z = profondeur_sas(a)
    cadre = demi-.043
    mur = demi+.026
    rampe = 1 if a['courseX']>0 else -1
    # Plancher relevé sur les bogies des 1N. Le raccord redescend vers le seuil.
    rehausse = .052 if simple else 0
    g = _Atelier((a['x'],seuil,0))
    plaque, bloc = g.plaque, g.bloc
    def sol_plat(mat, y, z0,z1, largeur):
        plaque(mat,1,y,z0,z1,-largeur,largeur,1)

    def disque(mat, s, x, y, u, r, n=12):
        points = [(s*x,y+r*cos(2*pi*j/n),u-s*r*sin(2*pi*j/n)) for j in range(n)]
        g.plan(mat, points, (-s,0,0))

    # Joint périphérique, tapis, tôles de raccord, stries de seuil.
    bloc('j',-mur-.006,mur+.006,-.019,-.002,-z+.001,z-.001)
    sol_plat('s',rehausse,-.96,.96,mur+.002)
    for k in (-1,1):
        depart = z-.148
        pente = rehausse/(depart-.96)
        n = (1+pente*pente)**-.5
        points = [(x,y,k*zz) for x,y,zz in ((-mur,rehausse,.96),(-mur,0,depart),
                                             (mur,0,depart),(mur,rehausse,.96))]
        g.plan('s',points[::k],(0,n,k*pente*n))
        sol_plat('i',0,k*depart,k*z,mur)
        for j in range(7):
            u = z-.016-j*.014
            sol_plat('j',.0016,k*u,k*(u-.005),cadre-.008)
        bloc('i',-cadre,cadre,-.006,.003,k*(z-.143),k*(z-.111))
        sol_plat('b',.0044,k*(z-.139),k*(z-.115),cadre-.014)
        for s in (-1,1):
            # Tableau décalé dans le flanc, joint noir et couvre-joint métallisé.
            bloc('j',s*cadre,s*(mur+.004),-.008,h+.072,k*(z-.081),k*z)
            bloc('i',s*(cadre+.006),s*(mur+.011),-.005,h+.015,k*(z-.099),k*(z-.076))
            plaque('j',0,s*(cadre+.004),.015,h-.012,k*(z-.096),k*(z-.081),-s)
        bloc('j',-cadre-.002,cadre+.002,h,h+.074,k*(z-.106),k*(z-.002))
        bloc('i',-cadre,cadre,h+.003,h+.031,k*(z-.135),k*(z-.103))
        plaque('l',1,h+.001,k*(z-.13),k*(z-.112),-cadre+.096,cadre-.096,-1)

    # Plafond cintré, diffuseurs et séparateurs métalliques.
    plafond = h+.068
    bloc('p',-mur-.008,mur+.008,plafond,plafond+.012,-z+.014,z-.014)
    for s in (-1,1):
        x0 = mur-.123
        for j in range(4):
            t0,t1 = j*pi/8,(j+1)*pi/8
            def arrondi(t,u):
                return (s*(x0+.123*sin(t)),plafond-.123*(1-cos(t)),u)
            points = [arrondi(t0,-z+.082),arrondi(t1,-z+.082),
                      arrondi(t1,z-.082),arrondi(t0,z-.082)]
            angle = (t0+t1)*.5
            g.plan('p',points[::s],(-s*sin(angle),-cos(angle),0))
        x = demi*(.50 if horizon else .42)
        L = .064 if horizon else .045
        bloc('j',s*x-L-.014,s*x+L+.014,plafond-.016,plafond+.004,-z+.102,z-.102)
        plaque('l',1,plafond-.018,-z+.116,z-.116,s*x-L,s*x+L,-1)
        for k in (-1,1):
            plaque('i',1,plafond-.019,k*.418,k*.428,s*x-L-.005,s*x+L+.005,-1)

    for s in (-1,1):
        escalier = not simple and s == rampe
        zone = .349 if escalier else .392
        def cote(mat, x, y0,y1, z0,z1):
            plaque(mat,0,s*x,y0,y1,z0,z1,-s)
        def boitier(mat, x0,x1, y0,y1,z0,z1):
            bloc(mat,s*x0,s*x1,y0,y1,z0,z1)

        for k in (-1,1):
            # Panneaux de service, plinthes, rainures et main courante coudée.
            boitier('p',mur,mur+.019,-.01,plafond+.003,k*zone,k*(z-.04))
            boitier('c',mur-.006,mur+.002,-.009,.665,k*(zone+.002),k*(z-.091))
            boitier('i',mur-.009,mur+.001,.663,.681,k*(zone+.003),k*(z-.085))
            boitier('j',mur-.012,mur-.004,-.007,.122,k*(zone+.001),k*(z-.089))
            cote('i',mur-.013,.082,.113,k*(zone+.009),k*(z-.096))
            cote('j',mur-.001,.689,plafond-.031,k*.825,k*.830)
            for y in (.402,1.481):
                disque('i',s,mur-.011,y,k*(z-.225),.041)
                disque('j',s,mur-.013,y,k*(z-.225),.029)
            # Les embouts s'enfoncent dans le parement, sans extrémité ouverte.
            rayon, x = .045, mur-.089
            trajet = [(mur+.003,.402,pi)]
            for j in range(4):
                t = j*pi/6
                trajet.append((x+rayon*(1-sin(t)),.402+rayon*(1-cos(t)),pi-t))
            for j in range(4):
                t = j*pi/6
                trajet.append((x+rayon*(1-cos(t)),1.481-rayon*(1-sin(t)),pi*.5-t))
            trajet.append((mur+.003,1.481,0))
            g.tube('r',[(s*xx,y,t if s>0 else pi-t) for xx,y,t in trajet],k*(z-.225),.017,8)

            # Boîtier de tirage rouge d'un côté, poussoir annulaire de l'autre.
            u = k*.689
            if s*k>0:
                boitier('j',mur-.022,mur+.001,1.19,1.438,u-.074,u+.074)
                cote('b',mur-.023,1.346,1.423,u-.063,u+.063)
                cote('a',mur-.025,1.247,1.331,u-.052,u+.052)
                boitier('a',mur-.055,mur-.019,1.255,1.279,u-.06,u+.06)
                for yy in (1.365,1.383,1.401):
                    cote('a',mur-.024,yy,yy+.006,u-.041,u+.041)
            else:
                boitier('i',mur-.019,mur+.001,.94,1.148,u-.056,u+.056)
                for j,(mat,r) in enumerate((('j',.045),('t',.036),('j',.029),('i',.023))):
                    disque(mat,s,mur-.021-.002*j,1.025,u,r,16)
                for d in (-1,1):
                    pts = [(s*(mur-.029),1.025+dy,u+d*dz)
                           for dy,dz in ((-.009,.005),(0,.017),(.009,.005))]
                    g.plan('j',pts[::s*d],(-s,0,0))
                for j in range(4):
                    cote('j',mur-.021,1.085+.011*j,1.089+.011*j,u-.029,u+.029)

        if escalier:
            _escalier(g,s,demi,zone,h,plafond)
        else:
            # Deux vantaux, pans coupés du vitrage et sérigraphie de contraste.
            boitier('j',mur+.032,mur+.046,-.008,plafond+.005,-zone-.01,zone+.01)
            haut = h-.073
            for k in (-1,1):
                boitier('i',mur-.017,mur+.035,-.005,haut+.04,k*(zone-.025),k*(zone+.026))
                boitier('c',mur+.013,mur+.034,rehausse,haut,k*.006,k*(zone-.022))
                points = [(.052,.15),(.321,.15),(.321,haut-.194),(.25,haut-.060),(.052,haut-.060)]
                g.plan('v',[(s*(mur+.011),y,k*u) for u,y in points[::k*s]],(-s,0,0))
                for y in (.826,1.395):
                    cote('j',mur+.009,y-.043,y+.043,k*.049,k*.324)
                    cote('b',mur+.007,y-.018,y+.018,k*.053,k*.32)
                    for j in range(4):
                        disque('v',s,mur+.005,y,k*(.084+j*.067),.010,8)
            boitier('i',mur+.003,mur+.019,.72,.879,.009,.052)
            disque('t',s,mur+.001,.812,.031,.017)
            disque('j',s,mur-.001,.812,.031,.011)
            boitier('i',mur-.009,mur+.022,rehausse-.004,rehausse+.007,-zone+.006,zone-.006)
            cote('b',mur+.029,haut+.022,haut+.04,-.083,.083)
    return g.livrer(palette)


def _escalier(g,s,demi,zone,h,plafond):
    """Première volée. L'extension hors du palier tient dans |Z|≤0,36 m."""
    bloc, plaque = g.bloc, g.plaque
    depart = demi-.106
    arrivee = demi+.614
    def piece(mat,x0,x1,y0,y1,z0,z1):
        bloc(mat,s*x0,s*x1,y0,y1,z0,z1)
    piece('j',demi+.032,demi+.051,h-.148,plafond+.004,-zone-.006,zone+.006)
    piece('j',demi+.044,arrivee+.012,h-.15,h-.13,-zone-.004,zone+.004)
    piece('v',arrivee,arrivee+.011,.6,h-.137,-zone,zone)
    # Quatre nez de marche contrastés, avec bande d'éveil lumineuse en rive.
    for j in range(4):
        x = depart+.211*j
        y = (j+1)*.178
        fin = min(arrivee+.003,x+.213)
        piece('j',x,fin,y-.184,y-.008,-zone-.003,zone+.003)
        piece('s',x-.006,fin-.001,y-.033,y,-zone+.002,zone-.002)
        piece('i',x-.017,x+.027,y-.026,y+.002,-zone+.006,zone-.006)
        plaque('b',1,y+.003,-zone+.011,zone-.011,s*(x-.014),s*(x+.021),1)
        plaque('c',0,s*(x-.002),y-.164,y-.048,-zone+.004,zone-.004,-s)
        for k in (-1,1):
            plaque('l',0,s*(x-.003),y-.135,y-.105,k*.27,k*.323,-s)
    # Joues latérales, panneaux en retrait et tube sur consoles.
    t = np.arctan2(.178,.211)
    for k in (-1,1):
        piece('p',demi+.023,arrivee+.005,.022,h-.144,k*(zone-.003),k*(zone+.010))
        piece('i',demi+.007,demi+.042,.011,h-.119,k*(zone-.009),k*(zone+.009))
        def yrampe(x):
            return .979+(x-depart)*.178/.211
        x = depart+.024
        rayon = .075
        xc = x+rayon
        yc = yrampe(xc-rayon*sin(t))-rayon*cos(t)
        chemin = [(x,.163,pi*.5)]
        for angle in np.linspace(pi*.5,t,4):
            chemin.append((xc-rayon*sin(angle),yc+rayon*cos(angle),angle))
        chemin.append((arrivee+.005,yrampe(arrivee+.005),t))
        g.tube('r',[(s*xx,y,a if s>0 else pi-a) for xx,y,a in chemin],k*.295,.017,10)
        for xx in (demi+.11,demi+.49):
            piece('i',xx-.014,xx+.014,yrampe(xx)-.021,yrampe(xx)+.005,k*.295,k*.352)
    # Pictogramme blanc d'escalier sur le linteau.
    for i in range(4):
        y = h-.087+.016*i
        u = s*(-.05+.025*i)
        plaque('b',0,s*(demi+.03),y,y+.009,u,u+s*.025,-s)
        if i:
            plaque('b',0,s*(demi+.03),y-.016,y,u,u+s*.009,-s)
