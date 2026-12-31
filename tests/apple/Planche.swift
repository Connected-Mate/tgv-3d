import AppKit
import ImageIO

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(2)
}

let args = CommandLine.arguments
guard args.count >= 5, (args.count - 3).isMultiple(of: 2),
      let columns = Int(args[2]), columns > 0, columns <= (args.count - 3) / 2 else {
    fail("Planche sortie.png colonnes légende image.png […]")
}
let images = stride(from: 3, to: args.count, by: 2).map { i in
    let url = URL(fileURLWithPath: args[i + 1])
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
        fail("Image illisible — \(url.path)")
    }
    return (args[i], image)
}
let rows = (images.count + columns - 1) / columns
let w = images.map { $0.1.width }.max() ?? 0
let h = images.map { $0.1.height }.max() ?? 0
let margin = 16, caption = 44
let width = (w + margin) * columns + margin
let height = (h + margin + caption) * rows + margin
guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                          bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
else { fail("Création de la planche impossible") }
ctx.setFillColor(red: 0.065, green: 0.093, blue: 0.15, alpha: 1)
ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
for (i, cell) in images.enumerated() {
    let (label, image) = cell
    let x = margin + (i % columns) * (w + margin)
    let y = margin + (rows - 1 - i / columns) * (h + caption + margin)
    ctx.setFillColor(red: 0.87, green: 0.89, blue: 0.93, alpha: 1)
    ctx.fill(CGRect(x: x, y: y, width: w, height: h))
    ctx.draw(image, in: CGRect(x: x + (w - image.width) / 2, y: y + (h - image.height) / 2,
                               width: image.width, height: image.height))
    (label as NSString).draw(at: CGPoint(x: x, y: y + h + (columns == 4 ? 6 : 12)), withAttributes: [
        .font: NSFont.systemFont(ofSize: columns == 4 ? 27 : 18, weight: .medium),
        .foregroundColor: NSColor.white
    ])
}
let output = URL(fileURLWithPath: args[1])
guard let dest = CGImageDestinationCreateWithURL(output as CFURL, "public.png" as CFString, 1, nil),
      let board = ctx.makeImage() else { fail("Préparation du PNG impossible") }
CGImageDestinationAddImage(dest, board, nil)
guard CGImageDestinationFinalize(dest) else { fail("Écriture impossible — \(output.path)") }
