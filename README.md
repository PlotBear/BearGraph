# BearGraph

Mermaid is an output format only. Keep parsing, importing and conversion from Mermaid out of this repository, including its examples, build tools and playground.

An open-source toolkit for structured diagrams.

Define, validate and render structured diagrams with a unified graph model. BearGraph reads BearGraph v1 only and draws the geometry stored in each document. Mermaid is output only. For live updates the host supplies geometry. PlotBear is the editor that provides layout and editing interactions. BearGraph includes no automatic layout, editor or Mermaid importer.

[Open BearGraph Playground](https://plotbear.github.io/BearGraph/) · [Browse examples](https://plotbear.github.io/BearGraph/#examples) · [Read the docs](https://plotbear.github.io/BearGraph/#docs)

[Family support matrix](docs/renderer.md#support-matrix) · [Document and geometry](docs/architecture.md#data-flow) · [Protocol version policy](docs/graph-json.md#version-policy)

## Install

```bash
npm install @plotbear-labs/beargraph
```

This release is an alpha. Use ESM imports.

[Canvas lifecycle and properties](docs/api-reference.md) · [Schema](src/spec/schema.json) · [35 examples](examples/gallery)

## Run the preview

Use Node 22.22+ and npm.

```sh
npm ci
npm run build
npm test
npm run dev
```

For a second local server run `npm run dev:parallel -- --port 5196`. Each parallel port uses its own Vite cache. In the preview, scroll to zoom around the pointer, drag to pan and choose Fit to reset.

Open the local Vite URL to compare Canvas, SVG and LeaferJS, inspect geometry and download files. The playground and `createCanvas()` default to Canvas 2D. Set `backend: "svg"` if your application needs SVG DOM elements.

Visit `#performance` for a repeatable LeaferJS rendering demo. It draws 11,520 BearGraph components as individual paths, without an embedded image or SVG scene. This measures a snapshot, not interactive frame rate.

For a production site use `npm run site`. For browser checks install Chromium via `npx playwright install chromium` and use `npm run e2e` with CI=true, or use local Chrome by default.

## Verify the package

After building and installing the browser, run `npm run check:package`. This packs the library and installs it in a temporary project outside the repository. The check compiles the standalone example, loads the schema, runs Node ESM and tests SVG, Canvas and PNG in a browser. It never publishes to npm.

## Render a flowchart

After building, run this as an ESM script from the repository root.

```js
import { GraphDocument, GraphRenderer } from '@plotbear-labs/beargraph'
import graph from './examples/flowchart/graph.json' with { type: 'json' }

const doc = new GraphDocument(graph)
console.log(GraphRenderer.svg(doc.toJSON()))
```

The SDK includes immutable document operations, JSON Pointer setters, nine themes, a managed canvas and Mermaid emission for 33 component families. The protocol uses `format: "beargraph"`. Readers reject other format names.

The gallery includes a two-sided mindmap drawn from objects and explicit routes, plus 34 precomputed vector scenes. For live integrations supply updated geometry on edits or use `createBearGraphRenderer` with a host layout provider. Automated layout and editor interactions remain outside the package.

The full schema covers more families than the drawing profile. Missing geometry raises an error. The library includes no editor, automatic layout, Mermaid import, AI or professional file conversion.

## Documentation

[Introduction](docs/introduction.md) · [Getting started](docs/getting-started.md) · [BearGraph v1](docs/graph-json.md) · [Validation](docs/validator.md) · [Drawing](docs/renderer.md) · [Export](docs/exporters.md) · [API](docs/api-reference.md) · [Examples](docs/examples.md) · [Architecture](docs/architecture.md)

MIT. See [notices](NOTICE.md) and [dependency inventory](licenses.csv).
