import Foundation
import CoreGraphics
import ImageIO

// Illustration vectorielle en coordonnées 1024 × 1024, rendue à chaque taille.
let espace = CGColorSpace(name: CGColorSpace.sRGB)!
func teinte(_ rgb: Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(colorSpace: espace, components: [
        CGFloat(rgb >> 16 & 255) / 255, CGFloat(rgb >> 8 & 255) / 255,
        CGFloat(rgb & 255) / 255, alpha
    ])!
}

func dessin(_ taille: Int) -> CGImage {
    let c = CGContext(data: nil, width: taille, height: taille, bitsPerComponent: 8,
                      bytesPerRow: 0, space: espace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let e = CGFloat(taille) / 1024
    c.translateBy(x: 0, y: CGFloat(taille))
    c.scaleBy(x: e, y: -e)
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }
    func debut(_ x: CGFloat, _ y: CGFloat) { c.move(to: p(x, y)) }
    func trait(_ x: CGFloat, _ y: CGFloat) { c.addLine(to: p(x, y)) }
    func courbe(_ a: CGFloat, _ b: CGFloat, _ d: CGFloat, _ f: CGFloat, _ x: CGFloat, _ y: CGFloat) {
        c.addCurve(to: p(x, y), control1: p(a, b), control2: p(d, f))
    }
    func plein(_ rgb: Int, _ alpha: CGFloat = 1) {
        c.setFillColor(teinte(rgb, alpha))
        c.fillPath()
    }
    func degradé(_ couleurs: [Int], _ a: CGPoint, _ b: CGPoint) {
        c.saveGState()
        c.clip()
        let gradient = CGGradient(colorsSpace: espace, colors: couleurs.map { teinte($0) } as CFArray, locations: nil)!
        c.drawLinearGradient(gradient, start: a, end: b, options: [.drawsBeforeStartLocation,.drawsAfterEndLocation])
        c.restoreGState()
    }
    let cadre = CGPath(roundedRect: CGRect(x: 88, y: 88, width: 848, height: 848),
                       cornerWidth: 198, cornerHeight: 198, transform: nil)
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -12*e), blur: 20*e, color: teinte(0x110717, 0.28))
    c.addPath(cadre)
    plein(0x191321)
    c.restoreGState()
    c.addPath(cadre)
    c.clip()
    c.addPath(cadre)
    degradé([0x42304C, 0x191321, 0x100C16], p(300,60), p(490,904))

    // Soleil framboise. Le bord du disque reste visible derrière le pare-brise.
    c.addEllipse(in: CGRect(x: 386, y: 184, width: 464, height: 464))
    degradé([0xFF675F,0xF40C55,0x930A47],p(623,186),p(556,550))

    // Traverse et rails fuselés.
    debut(70,684); trait(886,684); trait(70,732)
    degradé([0xBD0945,0xFF315D,0xFF7871],p(90,691),p(798,685))
    if taille >= 32 {
        debut(70,766); trait(687,723); trait(70,815)
        degradé([0x6C2149,0xEB1B59],p(71,797),p(663,723))
    }

    // Découpe de la rame en profil. Le raccord de toiture épouse la verrière.
    debut(70,348); trait(396,348)
    courbe(490,348,545,371,622,431)
    courbe(674,472,695,489,757,511)
    courbe(835,539,876,556,876,595)
    courbe(876,627,837,650,760,650)
    trait(70,650); c.closePath()
    let silhouette = c.path!
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: 9*e), blur: 20*e, color: teinte(0x160919, 0.30))
    c.setFillColor(teinte(0xFFFFFF))
    c.drawPath(using: .fill)
    c.restoreGState()

    c.saveGState()
    c.addPath(silhouette)
    c.clip()
    // Bas de caisse et bandeau de livrée.
    debut(70,560); trait(415,560)
    courbe(556,560,598,653,875,590)
    courbe(882,623,837,650,760,650); trait(70,650)
    degradé([0xE2DFEA,0xA6A1BE],p(670,576),p(662,655))
    debut(70,539); trait(380,539)
    courbe(557,539,599,651,876,587)
    courbe(875,605,852,621,811,628)
    courbe(608,655,533,595,389,595); trait(70,595)
    degradé([0xAF003D,0xF30850,0xFD4162],p(71,553),p(850,601))

    // Deux niveaux de baies et montant de la motrice.
    if taille >= 32 {
        for y in [CGFloat(385), 465] {
            for x in [CGFloat(61), 158, 255] {
                c.addPath(CGPath(roundedRect: CGRect(x:x,y:y,width:81,height:50),
                                 cornerWidth:10,cornerHeight:10,transform:nil))
            }
            plein(0x21182F)
        }
    } else {
        c.addRect(CGRect(x: 61, y: 394, width: 269, height: 97))
        plein(0x21182F)
    }

    // Pare-brise en deux pans, reflet du ciel sur la pointe du nez.
    debut(411,385); trait(438,385)
    courbe(519,385,586,445,673,501)
    trait(533,501)
    courbe(447,501,423,468,395,406)
    courbe(389,393,394,385,411,385)
    degradé([0x463052,0x191321],p(415,390),p(492,493))
    if taille >= 64 {
        debut(466,392)
        courbe(517,406,586,452,653,501)
        trait(570,501)
        courbe(537,458,502,422,459,385)
        degradé([0xBD93AB,0x442D52],p(510,397),p(595,495))
        debut(663,525); trait(722,525)
        courbe(743,525,788,547,800,560)
        trait(725,560); courbe(692,560,682,551,663,525)
        plein(0x21182F)
        debut(708,535); trait(728,535)
        courbe(738,535,761,546,767,550); trait(737,550)
        courbe(722,550,715,546,708,535)
        plein(0xFFF9E7)
    }
    c.restoreGState()
    c.setStrokeColor(teinte(0xFFFFFF, 0.26))
    c.setLineWidth(4)
    c.addPath(cadre)
    c.strokePath()
    return c.makeImage()!
}

let dossier = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
for base in [16, 32, 128, 256, 512] {
    for zoom in [1, 2] {
        let suffixe = zoom == 1 ? "" : "@2x"
        let url = dossier.appendingPathComponent("icon_\(base)x\(base)\(suffixe).png")
        let sortie = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil)!
        CGImageDestinationAddImage(sortie, dessin(base * zoom), nil)
        precondition(CGImageDestinationFinalize(sortie))
    }
}
