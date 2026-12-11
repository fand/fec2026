import Foundation
import CoreText
import CoreGraphics
let font = CTFontCreateWithName((CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "GeezaPro") as CFString, 240, nil)
let str = NSAttributedString(string: (CommandLine.arguments.count > 2 ? CommandLine.arguments[2] : "بيت"), attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font])
let line = CTLineCreateWithAttributedString(str)
var result: [[String: Any]] = []
for run in CTLineGetGlyphRuns(line) as! [CTRun] {
 let count=CTRunGetGlyphCount(run)
 var glyphs=[CGGlyph](repeating:0,count:count), positions=[CGPoint](repeating:.zero,count:count), indices=[CFIndex](repeating:0,count:count)
 CTRunGetGlyphs(run,CFRange(location:0,length:0),&glyphs)
 CTRunGetPositions(run,CFRange(location:0,length:0),&positions)
 CTRunGetStringIndices(run,CFRange(location:0,length:0),&indices)
 let actualFont=(CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName] as! CTFont
 for i in 0..<count {
  guard let path=CTFontCreatePathForGlyph(actualFont,glyphs[i],nil) else {continue}
  var d=""
  path.applyWithBlock { el in
   let e=el.pointee, p=e.points
   switch e.type {
    case .moveToPoint: d += "M\(p[0].x),\(p[0].y) "
    case .addLineToPoint: d += "L\(p[0].x),\(p[0].y) "
    case .addQuadCurveToPoint: d += "Q\(p[0].x),\(p[0].y) \(p[1].x),\(p[1].y) "
    case .addCurveToPoint: d += "C\(p[0].x),\(p[0].y) \(p[1].x),\(p[1].y) \(p[2].x),\(p[2].y) "
    case .closeSubpath: d += "Z "
    @unknown default: break
   }
  }
  let b=path.boundingBoxOfPath
  result.append(["glyph":Int(glyphs[i]),"index":indices[i],"x":positions[i].x,"y":positions[i].y,"bounds":[b.minX,b.minY,b.width,b.height],"path":d])
 }
}
let data=try JSONSerialization.data(withJSONObject:result,options:[.prettyPrinted,.sortedKeys])
print(String(data:data,encoding:.utf8)!)
