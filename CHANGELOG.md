# Changelog

## 0.1.0-alpha.4

- Expose the standalone renderer at `@plotbear-labs/beargraph/renderer` and narrow validator dependencies for browser bundles. No protocol changes.

## 0.1.0-alpha.3

- Browser change: `createCanvas()` now defaults to Canvas 2D. Pass `backend: "svg"` to keep the previous DOM behavior.
- Add optional LeaferJS rendering for direct geometry and a playground benchmark with 11,520 components.
- Refresh nine gallery documents across seven diagram families with final connector paths and matching vector scenes. No layout engine or Mermaid importer is included.
- Preserve schema error pointers when reporting validation failures.

## 0.1.0-alpha.2

- Precompile the npm schema validators so hosts can disable dynamic code generation. No protocol changes.

## 0.1.0-alpha.1

- Breaking change for preview users. All document readers and metadata input markers now require `beargraph`. Old Graph JSON documents are rejected without conversion.

## 0.1.0-alpha.0

Initial Graph JSON v1 schema, validation, immutable document operations, SVG and Canvas display, SVG and browser PNG export, simple Mermaid flowchart output and static playground.
