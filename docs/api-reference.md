# API reference

The ESM entry point is `@plotbear-labs/beargraph`. Run the JavaScript examples independently from the repository root after `npm ci` and `npm run build`. Some blocks read files checked into the repository. TypeScript blocks describe the call signatures.

The Drawing diagrams guide lists schema, validation, drawing and Mermaid support by family. Validation alone cannot confirm that geometry is available.

## Canvas lifecycle

```ts
createCanvas(options: CanvasOptions): BearGraphCanvas
canvas.load(input: unknown, provider?: GeometryProvider, options?: DrawOptions): Promise<RendererSettleResult>
canvas.edit(fn: (doc: GraphDocument) => GraphDocument, provider?: GeometryProvider): Promise<RendererSettleResult>
canvas.redraw(options?: DrawOptions): Promise<RendererSettleResult>
canvas.fit(): Promise<RendererSettleResult>
canvas.subscribe(listener: (event: CanvasEvent) => void): () => void
canvas.dispose(): Promise<void>
```

Use an empty HTMLElement as `container`. The default backend is `canvas` (Canvas 2D). Set `backend: "svg"` for SVG elements in the DOM or `backend: "leafer"` for LeaferJS. `DrawOptions` can override `backend` and `viewport`. Call `await canvas.load(graph)` to use embedded geometry. To override it, pass final geometry or a provider `(doc, signal) => Geometry | Promise<Geometry>`. When geometry depends on the document, recompute it for each edit and respect the abort signal.

The canvas starts `idle`. A load enters `rendering`. A successful commit moves to `ready`, updates `revision` and exposes the current immutable `document`. A failed render rejects, enters `error` and retains the last committed surface. Invalid edits can throw before rendering. A superseded load resolves to `cancelled`. Await each dependent mutation in order. `subscribe` returns an unsubscribe function. `dispose` is idempotent, aborts pending work, releases the mounted surface and ends in `disposed`. Each instance needs its own container.

Browser example for a bundled ESM application with an empty `<div id="diagram"></div>`. Copy the sample JSON next to the module and adjust the import path to match the project.

```browser
import { createCanvas } from '@plotbear-labs/beargraph'
import sample from './mindmap-official.json' with { type: 'json' }

const canvas = createCanvas({
  container: document.getElementById('diagram'),
  onStateChange: ({ state, revision }) => console.log(state, revision)
})
await canvas.load(sample)
await canvas.setTheme('ocean')
await canvas.set('/components/0/data/objects/12/label', 'Apps')
await canvas.redraw({ backend: 'svg' })
console.log(canvas.document.serialize(), canvas.mermaid())
const png = await canvas.png()
console.log(png.type, canvas.svg().length)
// Call await canvas.dispose() when unmounting the view.
```

`canvas.svg()` and `canvas.mermaid()` return strings. `canvas.png()` returns a Promise of a Blob. Exports always reflect the last committed document. Reading before the first commit throws `NO_DOCUMENT`.

## Properties and themes

```ts
GraphDocument.create(id: string, width?: number, height?: number): GraphDocument
doc.get(path: string): unknown
doc.set(path: string, value: unknown): GraphDocument
doc.unset(path: string): GraphDocument
doc.setMany(changes: readonly PropertyChange[]): GraphDocument
doc.transaction(change: (draft: Graph) => void): GraphDocument
doc.setTheme(id: DiagramThemeId, fillOpacity?: number): GraphDocument
doc.addObject(componentId: string, object: Data & { id: string }): GraphDocument
doc.removeObject(componentId: string, objectId: string): GraphDocument
```

`create` makes an empty 960 × 540 flowchart by default. Every field is addressable with a JSON Pointer. Use zero-based array indices and append with `/-`. Escape a literal slash as `~1` and a tilde as `~0`. The parent must exist. `get("")` returns a detached graph. Missing leaf reads return `undefined`. Removing a required field fails validation.

`setMany` takes ordered `{ path, value }` or `{ path, remove: true }` entries. The complete batch validates once. Use a synchronous `transaction` for coordinated changes across nodes, edges and ports. Setters return a new document. The same `get`, `set`, `unset`, `setMany` and `setTheme` calls on a canvas operate on its committed document. Canvas writes return a Promise and trigger rendering.

```js
import { GraphDocument, DIAGRAM_THEMES } from '@plotbear-labs/beargraph'

const draft = GraphDocument.create('notes')
const next = draft.setMany([
  { path: '/theme/text/fontSizePt', value: 14 },
  { path: '/page/width', value: 1280 }
]).setTheme('forest', 0.85)
console.log(next.get('/metadata/diagramTheme/id')) // forest
console.log(DIAGRAM_THEMES.map(t => t.id))
```

`DIAGRAM_THEMES` contains paper, lavender, ocean, forest, plum, clay, graphite, macaron and cartoon. `getDiagramTheme(id)` returns a palette or undefined. `customDiagramThemeId(name, '#286B96')` creates a custom ID or returns undefined. `resolveDiagramTheme(ref)` resolves a versioned reference. Opacity ranges from 0 to 1. Direct styles override palette defaults. In precomputed scenes only palette-bound paints respond to theme changes. Explicit colors remain fixed.

Change a nested style and a label together. Object data uses array indices. Its corresponding style uses the object ID as a key. This example escapes the ID before constructing a pointer.

```js
import { GraphDocument, GraphRenderer } from '@plotbear-labs/beargraph'
import sample from './examples/gallery/mindmap-official.json' with { type: 'json' }

const doc = new GraphDocument(sample)
const id = doc.get('/components/0/data/objects/12/id')
const key = id.replaceAll('~', '~0').replaceAll('/', '~1')
const style = '/components/0/style/objects/' + key
const next = doc.setTheme('ocean').setMany([
  { path: '/components/0/data/objects/12/label', value: 'Apps' },
  { path: style + '/text', value: { fontSizePt: 13 } },
  { path: style + '/strokeDasharray', value: [4, 2] }
])
const svg = GraphRenderer.svg(next.toJSON())
if (!svg.includes('Apps') || !svg.includes('stroke-dasharray="4 2"')) {
  throw new Error('Style or label did not reach the SVG')
}
```

## Host integration

```ts
validateBearGraph(input: unknown, options?: ValidationOptions): ValidationResult<BearGraphV1>
bearGraphToMermaid(graph: BearGraphV1, options?: MermaidEmitOptions): string
createBearGraphRenderer(options: GraphJsonRendererOptions): Promise<GraphJsonRenderer>
renderToSvg(graph: BearGraphV1, options: RenderToSvgOptions): Promise<string>
```

`validateBearGraph` uses the built-in component registry unless overridden. It accepts canonical BearGraph documents. A successful result exposes `value`. Issues use `jsonPointer`. `GraphDocument` requires the same format. For structured component data keep the original library references intact.

```js
import { validateBearGraph, bearGraphToMermaid } from '@plotbear-labs/beargraph'
import sample from './examples/gallery/er-model.json' with { type: 'json' }

const result = validateBearGraph(sample)
if (!result.valid) throw new Error(result.issues[0].message)
console.log(bearGraphToMermaid(result.value, { includeDiagramTheme: false }))
```

For an editor with a layout engine, create a registry using `createComponentDefinitionRegistry()` and call `registerProductionFamilyDefinitions(registry)`. Pass `registry` and a synchronous `layout(graph, context)` returning `SharedLayoutSnapshot`. The layout must match the current document and supply final vector parts. Architecture diagrams need host text measurement. A mounted renderer also requires `container` and accepts `initialDocument`, `assets`, `resolver` and `observers`.

`renderer.update(graph)` resolves to validation issues. Subscribe through `renderer.on(type, listener)` for componentClick, componentActivate, objectClick or portClick. Call the returned function to unsubscribe and `await renderer.dispose()` on unmount. The component registry contains 58 definitions. Layout computation and interaction controls remain in the host.

`sharedLayoutVectorParts(snapshot)` extracts canonical parts. `renderSharedLayoutToSvg(snapshot, { mode: 'node', parts })` returns markup and a geometry comparison. Use `renderBrowserSharedLayoutToSvg` for browser serialization. `executeGraphCommand(graph, command, context)` validates a semantic command with actor, time and optional registry, returning a document, changes and diagnostics. The default command registry includes `setPieValue`. Supply a registry for application-specific commands.

Replay the checked-in pie snapshot from Node. A live editor should replace the fixed callback with its layout provider after each change. The renderer checks the document ID. The provider is responsible for freshness within the same ID.

```js
import { createComponentDefinitionRegistry, registerProductionFamilyDefinitions, renderToSvg } from '@plotbear-labs/beargraph'
import pie from './examples/gallery/pie-official.json' with { type: 'json' }
import snapshot from './tests/fixtures/pie.json' with { type: 'json' }

const registry = createComponentDefinitionRegistry()
registerProductionFamilyDefinitions(registry)
const svg = await renderToSvg(pie, { registry, layout: () => snapshot })
if (!svg.includes('Calcium')) throw new Error('Missing pie label')
console.log(svg.length)
```

## GraphDocument

```ts
new GraphDocument(input: unknown)
GraphDocument.parse(json: string): GraphDocument
doc.toJSON(): Graph
doc.serialize(): string
```

Pass a parsed value to the constructor or JSON text to `parse`. Both validate and take a deep copy. `toJSON` returns a detached value, including nested ports and object styles. `serialize` writes compact JSON including embedded geometry. Syntax errors produce `JSON_SYNTAX`. Schema or reference failures throw `GraphError`.

```js
import { GraphDocument } from '@plotbear-labs/beargraph'
import input from './examples/flowchart/graph.json' with { type: 'json' }

const doc = new GraphDocument(input)
const restored = GraphDocument.parse(doc.serialize())
console.log(restored.node('n0').data.label) // Draft
```

## Read and edit

```ts
doc.node(id: string): Node | undefined
doc.edge(id: string): Edge | undefined
doc.object(componentId: string, objectId: string): Data | undefined
doc.addNode(node: Node): GraphDocument
doc.addEdge(edge: Edge): GraphDocument
doc.updateNode(id: string, patch: Partial<Omit<Node, "id">>): GraphDocument
doc.updateEdge(id: string, patch: Partial<Omit<Edge, "id">>): GraphDocument
doc.updateObject(componentId: string, objectId: string, patch: Data): GraphDocument
doc.removeEdge(id: string): GraphDocument
doc.removeNode(id: string): GraphDocument
```

Lookups return copies and use `undefined` for missing IDs. Objects live under a component's `data.objects` array. Each edit returns a new validated document. Patches replace the supplied top-level fields and preserve the ID. Spread the previous nested value to keep unrelated properties. Remove incident edges and dependent children before deleting a node. Unknown targets raise `UNKNOWN_COMPONENT`, `UNKNOWN_EDGE` or `UNKNOWN_OBJECT`.

```js
import { GraphDocument, GraphRenderer } from '@plotbear-labs/beargraph'
import sample from './examples/gallery/mindmap-official.json' with { type: 'json' }

const doc = new GraphDocument(sample)
const node = sample.components[0]
const branch = node.data.objects.find(o => o.label === 'Tools')
const next = doc.updateObject(node.id, branch.id, { label: 'Methods' })
const svg = GraphRenderer.svg(next.toJSON())
console.log(doc.object(node.id, branch.id).label, svg.includes('Methods')) // Tools true
```

This example reuses fixed boxes for a short replacement. Supply new boxes, wrap offsets and paths when the new text needs more space. Changes to the document do not run layout.

## GraphValidator

```ts
GraphValidator.validate(input: unknown): { valid: boolean; issues: Issue[] }
GraphValidator.read(input: unknown): Graph
type Issue = { code: string; path: string; message: string }
```

Use `validate` to report issues without throwing. Schema failure stops the reference pass. A valid result covers the v1 schema and checked references. Documents using the core library also undergo registered semantic checks. Geometry and export support are checked separately. `read` returns the canonical input by reference on success and throws `GraphError` otherwise.

```js
import { GraphValidator } from '@plotbear-labs/beargraph'
import graph from './examples/flowchart/graph.json' with { type: 'json' }

const draft = structuredClone(graph)
draft.connections[0].source.portId = 'missing'
console.log(GraphValidator.validate(draft).issues[0])
// UNKNOWN_PORT at /connections/0/source/portId
```

## GraphRenderer

```ts
GraphRenderer.svg(input: unknown, geometry?: Geometry, viewport?: Viewport): string
GraphRenderer.canvas(canvas: HTMLCanvasElement, input: unknown,
  geometry?: Geometry, viewport?: Viewport): Promise<void>
GraphRenderer.leafer(canvas: HTMLCanvasElement, input: unknown,
  geometry?: Geometry, viewport?: Viewport): Promise<void>
type Viewport = { zoom?: number; x?: number; y?: number }
```

`input` is a parsed graph. Pass `doc.toJSON()` for an SDK document. SVG works in Node and browsers. Canvas requires a browser 2D context, resizes the backing store and replaces its contents. Await drawing before reading pixels. Scene drawing also requires image decoding and permission to load local blob images.

The viewport scales around the top-left, then translates by x and y drawing units. Defaults are `{ zoom: 1, x: 0, y: 0 }`. A nonpositive zoom or nonfinite transform raises `INVALID_VIEW`. The viewport never changes the document.

```js
import { GraphRenderer } from '@plotbear-labs/beargraph'
import graph from './examples/flowchart/graph.json' with { type: 'json' }

const svg = GraphRenderer.svg(graph, undefined, { zoom: 1.25, x: -40, y: -10 })
console.log(svg.slice(0, 80))
```

## Embedded geometry

The renderer uses `graph.geometry` by default. An explicit second argument overrides it for a single SVG render. The same rule applies to Canvas after the element and graph arguments.

```ts
type Point = { x: number; y: number }
type Bounds = { x?: number; y?: number; width: number; height: number }
type Geometry = {
  boxes?: Record<string, Required<Bounds>>
  paths?: Record<string, {
    points: Point[]; label?: Point; curve?: "cubic"
    stroke?: string; strokeWidth?: number
  }>
  slots?: Record<string, number>
  wrap?: Record<string, number[]>
  scene?: VectorScene
}
```

For direct drawing, provide page-space boxes keyed by component or mindmap object ID. Free top-level nodes may carry coordinates in `bounds`. Paths are keyed by edge ID or child object ID. Each contains endpoints in drawing order. A cubic requires exactly four points, including two controls. A labeled edge needs an explicit `label` anchor. Wrap offsets are increasing UTF-16 positions inside the original label. Line breaks also accept newlines and `<br>`.

## Vector scenes

```ts
sceneRevision(graph: Graph): string
type VectorScene = {
  revision: string
  viewBox: [number, number, number, number]
  attrs: Record<string, string>
  children: Layer[]
}
```

A host may supply final vector primitives in `geometry.scene`. This takes precedence over boxes and paths. `viewBox` is left, top, width and height. A `Layer` has a `type`, string `attrs`, optional `children` and optional `text` or `field`. A field is an array of property names starting at the graph root and must resolve to a string. It overrides literal text. Supported primitives include groups, paths, lines, polygons, rectangles, ellipses, circles, text, spans, clipping, markers and linear gradients. Resources must reference local IDs.

The host computes the scene and attaches `sceneRevision(graph)`. The revision covers the semantic document and excludes geometry itself. Theme identifiers are excluded so palette changes reuse the same geometry. After other edits regenerate the scene, including positions and text, before computing a new revision. Reusing a stale scene raises `STALE_SCENE`. The gallery uses this mode for 34 reference illustrations. These examples do not provide automatic drawing of arbitrary graphs in those families.

```js
import { GraphRenderer } from '@plotbear-labs/beargraph'
import sample from './examples/gallery/er-model.json' with { type: 'json' }

console.log(GraphRenderer.svg(sample).length)
```

## Exporters

```ts
SvgExporter.export(input: unknown, geometry?: Geometry): string
PngExporter.export(input: unknown, geometry?: Geometry): Promise<Blob>
MermaidExporter.export(input: unknown, options?: MermaidEmitOptions): string
```

SVG and PNG export the entire drawing independently of the preview transform. PNG needs a browser. Await the returned Blob and use `URL.createObjectURL` for a download, then release it with `URL.revokeObjectURL`. Canvas dimensions are limited to 16,384 pixels per axis and 32 million pixels overall.

`MermaidExporter.export(graph, options)` emits current semantics for 33 registered families. Its default excludes diagram theme configuration. The lower-level `bearGraphToMermaid` includes it by default. Use `syntax: 'universal'` or `'latest'`. Layout, internal IDs and editor-specific appearance may have no Mermaid representation. Unsupported input may throw. The basic flowchart fixture uses a separate restricted mapping. The Mermaid output tab and download use the same exporter. BearGraph has no Mermaid input API.

```js
import { SvgExporter, MermaidExporter } from '@plotbear-labs/beargraph'
import graph from './examples/flowchart/graph.json' with { type: 'json' }
import { writeFileSync } from 'node:fs'

writeFileSync('diagram.svg', SvgExporter.export(graph))
console.log(MermaidExporter.export(graph))
```

## Errors

```ts
new GraphError(issues: Issue[])
fail(code: string, path: string, message: string): never
```

`GraphError.issues` contains structured diagnostics. Use the code for branching, the path for locating the input and the message for display. `fail` throws a single-issue error. Browser decoding or encoding can also fail with platform errors.

```js
import { GraphError, GraphRenderer } from '@plotbear-labs/beargraph'
import graph from './examples/flowchart/graph.json' with { type: 'json' }

try {
  GraphRenderer.svg(graph)
} catch (error) {
  if (!(error instanceof GraphError)) throw error
  console.log(error.issues[0].code) // MISSING_EDGE_PATH
}
```

`MISSING_LAYOUT` requires a complete box. `MISSING_EDGE_PATH` needs the full path including endpoints. `MISSING_LABEL_POSITION` requires an anchor. `UNSUPPORTED_GRAPH` means the direct drawing profile cannot draw this family. `INVALID_SCENE` means a layer, attribute or local reference failed validation.

## Protocol types

`schemaVersion` is the literal 1. `graphSchema` is the bundled Draft 2020-12 schema, also exported at `@plotbear-labs/beargraph/schema`. The canonical format is `beargraph`.

`Graph` holds the page, metadata, theme, library references, components, connections and assets. `Node` describes one component. `Port` binds a component or its internal object to a side and offset. `Edge` connects two `Endpoint` values using component and port IDs. `Data` is a string-keyed record of unknown values. Narrow payloads before using them. The runtime schema is authoritative for family-specific fields.
