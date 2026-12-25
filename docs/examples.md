# Examples

## Direct drawing

Choose Mindmap to inspect 15 objects, 14 branches and per-object styling. The two-sided tree uses final boxes and cubic control points. The SDK reads labels and colors from the document. Use `updateObject` in the API reference to rename a branch. The SDK flowchart and ER samples demonstrate basic boxes, ports, routes and label anchors.

## Gallery

The 35 English examples cover 33 diagram families. Each file under `examples/gallery` is a complete BearGraph document including its drawing data in `geometry`. Mermaid is generated only on export. JS shows a standalone program for that file.

The 34 examples with `geometry.scene` replay precomputed primitives. These fixtures test vector fidelity and file handling. They cannot verify edit parity or replace a host layout provider.

## Diagnostics

Choose Missing coordinates or Unsupported diagram to inspect a rendering error on an otherwise valid graph. Downloads are disabled until rendering succeeds.
