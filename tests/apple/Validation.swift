import CoreGraphics
import Foundation
import ImageIO

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(2)
}

func rgba(_ file: String) -> [UInt8] {
    guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
          image.width == 800, image.height == 608 else {
        fail("Image de porte illisible ou dimensions différentes de 800 × 608 — \(file)")
    }
    let w = image.width, h = image.height
    var bytes = [UInt8](repeating: 0, count: w * h * 4)
    bytes.withUnsafeMutableBytes { data in
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let ctx = CGContext(data: data.baseAddress, width: w, height: h,
                                  bitsPerComponent: 8, bytesPerRow: 4 * w, space: space,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue |
                                      CGBitmapInfo.byteOrder32Big.rawValue) else {
            fail("Conversion en RGBA impossible")
        }
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    }
    return bytes
}

let args = CommandLine.arguments
guard args.count == 8, ["G", "D"].contains(args[2]) else {
    fail("Validation rame G|D t0.png t3.png t6.png t9.png t12.png")
}
let reference = rgba(args[3])
let opening = args[2] == "G" ? 3 : 9

// Sous les vitrages des deux rames, pour éviter de voir bouger le vantail opposé.
let panel = CGRect(x: 200, y: 380, width: 400, height: 70)
func changed(_ image: [UInt8], in rect: CGRect) -> Double {
    var count = 0
    for y in Int(rect.minY)..<Int(rect.maxY) {
        for x in Int(rect.minX)..<Int(rect.maxX) {
            let i = (y * 800 + x) * 4
            for j in i..<(i + 3) {
                if abs(Int(reference[j]) - Int(image[j])) > 8 {
                    count += 1
                    break
                }
            }
        }
    }
    return Double(count) / Double(rect.width * rect.height)
}

var valid = true
for (seconds, path) in zip([3, 6, 9, 12], args.dropFirst(4)) {
    let image = rgba(path)
    let full = changed(image, in: CGRect(x: 0, y: 0, width: 800, height: 608))
    let lower = changed(image, in: panel)
    let bothClosed = seconds.isMultiple(of: 6)
    let ok = bothClosed ? full < 0.001 :
        seconds == opening ? full > 0.02 && lower > 0.02 : lower < 0.001
    print(args[1], args[2], seconds, "s",
          String(format: "— vue %.4f %% · panneau %.4f %%", full * 100, lower * 100),
          ok ? "OK" : "ÉCHEC")
    if !ok { valid = false }
}
if !valid { exit(1) }
