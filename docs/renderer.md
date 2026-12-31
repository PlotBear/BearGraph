# Drawing diagrams

Validation does not guarantee renderability. The schema describes document structure. Validation also checks references and component rules. Drawing needs final geometry. Exporting Mermaid reads the semantic document independently of the drawing.

## Support matrix

The first two columns after Family cover the v1 schema and registered core definitions. Direct drawing uses `GraphRenderer` with explicit coordinates. Gallery reports the rendering input used by each example. Mermaid means the writer handles the checked-in core samples. Individual unsupported inputs may still fail.

| Family | Schema | Validation | Direct drawing | Gallery | Mermaid |
| --- | --- | --- | --- | --- | --- |
| agentflow | Yes | Yes | No | Vector scene | Yes |
| architecture | Yes | Yes | No | Vector scene | Yes |
| block | Yes | Yes | No | Vector scene | Yes |
| c4 | Yes | Yes | No | Vector scene | Yes |
| class | Yes | Yes | No | Vector scene | Yes |
| cynefin | Yes | Yes | No | Vector scene | Yes |
| er | Yes | Yes | Basic entities | Vector scene | Yes |
| eventmodeling | Yes | Yes | No | Vector scene | Yes |
| flowchart | Yes | Yes | Basic nodes | Vector scene | Yes |
| gantt | Yes | Yes | No | Vector scene | Yes |
| gitgraph | Yes | Yes | No | Vector scene | Yes |
| ishikawa | Yes | Yes | No | Vector scene | Yes |
| journey | Yes | Yes | No | Vector scene | Yes |
| kanban | Yes | Yes | No | Vector scene | Yes |
| mindmap | Yes | Yes | Single tree | Boxes and paths | Yes |
| packet | Yes | Yes | No | Vector scene | Yes |
| pie | Yes | Yes | No | Vector scene | Yes |
| quadrant | Yes | Yes | No | Vector scene | Yes |
| radar | Yes | Yes | No | Vector scene | Yes |
| railroad | Yes | Yes | No | Vector scene | Yes |
| requirement | Yes | Yes | No | Vector scene | Yes |
| sankey | Yes | Yes | No | Vector scene | Yes |
| sequence | Yes | Yes | No | Vector scene | Yes |
| state | Yes | Yes | No | Vector scene | Yes |
| swimlanes | Yes | Yes | No | Vector scene | Yes |
| timeline | Yes | Yes | No | Vector scene | Yes |
| treemap | Yes | Yes | No | Vector scene | Yes |
| treeview | Yes | Yes | No | Vector scene | Yes |
| usecase | Yes | Yes | No | Vector scene | Yes |
| venn | Yes | Yes | No | Vector scene | Yes |
| wardley | Yes | Yes | No | Vector scene | Yes |
| xychart | Yes | Yes | No | Vector scene | Yes |
| zenuml | Yes | Yes | No | Vector scene | Yes |

All families can use a matching vector scene or a host-provided shared layout snapshot. A scene contains final drawing primitives. It cannot compute new geometry after edits. The basic ER fixture has no Mermaid mapping. The two core ER examples use the registered writer.

## Document geometry

Use `GraphRenderer.svg(graph)` for a string or `await GraphRenderer.canvas(canvas, graph)` for a browser canvas. See the API reference for signatures. Direct drawing supports basic flowcharts, single-component mindmaps and simple ER entity labels and relationships.

Mindmap objects require an id, type, label, order and shape. Each child references its parent by parentId. Use one of seven shapes when authoring a mindmap. The choices are `default`, `rect`, `rounded-rect`, `circle`, `cloud`, `bang` and `hexagon`. Default nodes use rounded corners. Supply square boxes for circles. The book icon uses a simple line symbol.

Set per-object paint through `style.objects[id]`. The drawing profile reads fill, stroke, strokeWidth, fillOpacity, strokeOpacity, strokeDasharray, textColor and text.fontSizePt. A child style overrides its component style. A baked scene needs replacement geometry for style edits other than palette changes.

Supply full coordinates and explicit paths. A cubic path takes start, control 1, control 2 and end in that order. Direct drawing uses RGB hex, black, white, red, green, blue, transparent or none. Lines support arrow, classic and none markers. Rotation and asset references are outside this profile.

## LeaferJS

Install the optional peer with `npm install leafer-ui@^2.3.4`. Use `await GraphRenderer.leafer(canvas, graph)` or `createCanvas({ container, backend: "leafer" })`. Direct geometry uses LeaferJS paths and text. Each draw commits a snapshot and releases the scene. Embedded vector scenes use SVG compatibility rendering to preserve clips and gradients.

## Precomputed scenes

A scene carries its own frame and a validated tree of vector primitives. SVG serializes the tree. Browser Canvas and PNG decode the same SVG and paint it on white. Only local resource references are supported. No runtime parser, routing or automatic layout is bundled.
