# Exporters

## SVG and PNG

`SvgExporter.export(graph)` returns full-page SVG. `await PngExporter.export(graph)` returns a PNG Blob in a browser with Canvas 2D. The Node PNG call rejects with `CANVAS_UNAVAILABLE`. The preview transform is excluded.

## Mermaid

`MermaidExporter.export(graph)` converts the current core document to source without the runtime diagram theme. `bearGraphToMermaid(value, { includeDiagramTheme: true })` includes theme configuration. Use `validateBearGraph` to obtain a typed value. The built-in writer covers 33 families and supports universal and latest syntax options. Unsupported combinations may throw. An original comment, placement or style with no Mermaid equivalent may not survive conversion.

The SDK basic flowchart sample uses a restricted mapping with generated identifiers. The SDK basic ER example lacks a complete mapping. Mermaid is output only. The preview and .mmd download use the same generated text.
