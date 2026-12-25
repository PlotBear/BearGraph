# Architecture

BearGraph v1 is the persistent document. The SDK verifies schema and references, then validates registered core components. The production registry contains 58 definitions across 33 families. The schema uses Ajv with all errors enabled. Browser environments must permit schema compilation.

## Data flow

```text
BearGraph document (semantics + geometry)
    ├── Renderer → SVG / Canvas → PNG
    └── Mermaid exporter → .mmd
```

The graph stores components, connections, labels and styles. A host such as the PlotBear editor computes boxes, routes and text positions, or supplies a prepared scene. The renderer reads the document and geometry together. After an edit that changes size or routing, provide matching geometry before drawing again. Basic nodes with free placement can store their own bounds.

## Host boundary

Use `createCanvas` for supplied geometry and `createBearGraphRenderer` for a component registry and layout provider. Layout algorithms and UI interactions belong to the host. A standalone document includes final drawing data under `geometry`. Explicit drawing overrides are transient. A provider can regenerate geometry after each committed change.

Direct SVG and Canvas share paths and text. Vector scenes serialize to SVG and use browser decoding for Canvas and PNG. The shared-layout renderer accepts canonical vector parts from an existing host. Mermaid emission consumes the current document independently.

## Integration status

The standalone playground exercises document editing and rendering. An editor migration also requires interaction, selection, history, persistence and export regression tests against its host. Keep the previous implementation available until those checks pass.
