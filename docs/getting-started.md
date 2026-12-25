# Getting started

BearGraph is available for review from source. The npm package is unpublished. The playground runs locally in your browser and requires no account.

## Build locally

Use Node.js 22.22 or later in the 22.x line and npm. Run these commands in a fresh terminal.

```bash
git clone https://github.com/PlotBear/BearGraph.git
cd BearGraph
npm ci
npm run build
npm test
npm run dev
```

Open the address printed by Vite. Select Mindmap, use Expand to inspect the entire tree, then switch between SVG and Canvas.

## From a document to SVG

This example needs only the package. Save it as `hello.mjs` and run `node hello.mjs > hello.svg`. A free, top-level node already has a complete bounding box. A connection also needs a path from the host.

```js
import { GraphDocument, GraphRenderer } from '@plotbear-labs/beargraph'

const doc = GraphDocument.create('hello', 220, 96).addNode({
  id: 'start', version: 1, libraryRef: 'basic',
  kind: 'flowchart.node', semanticFamily: 'flowchart', semanticKind: 'node',
  placement: { parentId: null, order: 0, mode: 'free' },
  bounds: { x: 20, y: 20, width: 180, height: 56 },
  data: { label: 'Hello BearGraph' }, layout: {}, style: {}, ports: []
})
const svg = GraphRenderer.svg(doc.toJSON())
console.log(svg)
```

## Render a gallery example

Save this as `preview.mjs` in the repository root. Run `node preview.mjs` after building and open `diagram.svg` in a browser.

```js
import { writeFileSync } from 'node:fs'
import { GraphRenderer } from '@plotbear-labs/beargraph'
import example from './examples/gallery/mindmap-official.json' with { type: 'json' }

const graph = example
writeFileSync('diagram.svg', GraphRenderer.svg(graph))
```

## Use a local package

Run `npm pack` after building. In another project run `npm install` with the path to the resulting `.tgz` file. Copy any example JSON separately. The gallery is excluded from the library package.

## Planned registry install

The following command is reserved for the future release. It will not install this preview today.

```bash
npm install @plotbear-labs/beargraph
```
