import AppKit
import Metal
import SceneKit

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(2)
}

let args = CommandLine.arguments
guard args.count == 13,
      let width = Int(args[3]), width > 0,
      let height = Int(args[4]), height > 0,
      let seconds = Double(args[5]), seconds.isFinite, seconds >= 0,
      let angle = Double(args[12]), angle > 0, angle < 180 else {
    fail("Rendu fichier.usdz vue.png largeur hauteur secondes x y z cibleX cibleY cibleZ angleVertical")
}
func vector(_ i: Int) -> SCNVector3 {
    guard let x = Double(args[i]), x.isFinite,
          let y = Double(args[i + 1]), y.isFinite,
          let z = Double(args[i + 2]), z.isFinite else { fail("Position de caméra ou cible invalide") }
    return SCNVector3(x, y, z)
}
guard let gpu = MTLCreateSystemDefaultDevice() else { fail("Metal indisponible") }
let model = URL(fileURLWithPath: args[1])
let scene: SCNScene
do {
    scene = try SCNScene(url: model, options: [
        .animationImportPolicy: SCNSceneSource.AnimationImportPolicy.playUsingSceneTimeBase
    ])
} catch {
    fail("Chargement de \(model.lastPathComponent) impossible — \(error.localizedDescription)")
}
let root = scene.rootNode
var geometries = 0, animations = 0
root.enumerateChildNodes { node, _ in
    if node.geometry != nil { geometries += 1 }
    if !node.animationKeys.isEmpty { animations += 1 }
}
guard geometries > 0 else { fail("Aucune géométrie dans \(model.lastPathComponent)") }
print(model.lastPathComponent, seconds, "s — géométries", geometries, "— nœuds animés", animations)

let camera = SCNCamera()
camera.fieldOfView = CGFloat(angle)
camera.projectionDirection = .vertical
camera.zNear = 0.035
camera.zFar = 350
let viewpoint = SCNNode()
viewpoint.camera = camera
viewpoint.position = vector(6)
viewpoint.look(at: vector(9))
root.addChildNode(viewpoint)

func light(_ kind: SCNLight.LightType, _ intensity: CGFloat, _ position: SCNVector3) {
    let light = SCNLight()
    light.type = kind
    light.intensity = intensity
    let node = SCNNode()
    node.light = light
    node.position = position
    node.look(at: SCNVector3Zero)
    root.addChildNode(node)
}
light(.ambient, 480, SCNVector3(1, 1, 1))
light(.directional, 1000, SCNVector3(-3, 6, 4))
light(.directional, 360, SCNVector3(2, 2, -3))
scene.background.contents = NSColor(srgbRed: 0.87, green: 0.89, blue: 0.93, alpha: 1)

let renderer = SCNRenderer(device: gpu, options: nil)
renderer.scene = scene
renderer.pointOfView = viewpoint
renderer.sceneTime = seconds
let image = renderer.snapshot(atTime: seconds, with: CGSize(width: width, height: height),
                              antialiasingMode: .multisampling4X)
guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
      let png = bitmap.representation(using: .png, properties: [:]) else {
    fail("Conversion du rendu en PNG impossible")
}
do {
    try png.write(to: URL(fileURLWithPath: args[2]), options: .atomic)
} catch {
    fail("Écriture du PNG impossible — \(error.localizedDescription)")
}
