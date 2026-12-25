# BearGraph protocol

The canonical `format` is `beargraph` and `schemaVersion` is `1`. `GraphDocument.parse` accepts legacy `graphjson` v1 input and normalizes its format before validation. Saving writes BearGraph. Migrate a copy first. Documents that violate the current field rules need repair. The strict schema and `validateBearGraph` require the canonical format.

Mermaid is an export format only. The SDK, examples and playground accept no Mermaid source. The current pre-release schema uses structured `metadata.mermaidConfig.value` export options and `metadata.c4View` for C4. Earlier preview files with parser provenance need to be saved again by their host.

## Version policy

`schemaVersion` identifies the persisted document structure and its interpretation. SDK releases, renderer protocol versions, component revisions and theme versions have separate numbering.

Within v1, a new optional field must preserve existing behavior when omitted. New readers must accept existing valid v1 documents. Older readers may reject an unknown field in a closed object. Writers targeting those readers should omit the field or agree on a supported SDK version first. Open extension records still follow their declared value types.

Removing or renaming a field, changing its meaning, adding a required field, narrowing an accepted range or removing an enum choice requires a new schema version and a documented migration. Readers must reject unsupported versions and preserve the original input for recovery. Changing the legacy format marker alone cannot repair incompatible data.

## Document structure

The root requires format, schemaVersion, id, page, metadata, libraries, theme, components, connections and assets. The document schema uses JSON Schema Draft 2020-12. Import the bundled `graphSchema` or open the published schema below. The identifier is stable across package patch releases.

Use `metadata.diagramType` for the family, `metadata.diagramTheme` for the palette, and `theme.text.fontSizePt` for the default point size. Page and box dimensions must be positive. Component positions may be negative. `placement.parentId` is null at the root. Each connection references a component and port at both ends. Asset and library identifiers must resolve.

## Value boundaries

Identifiers contain 1–256 characters. Font size is greater than zero and at most 1,000 points. Port offsets and opacity range from 0 to 1 inclusive. Stroke width is nonnegative. Line types are solid, dotted and dashed. A side is left, right, top or bottom. The optional `geometry` field holds the drawing data. Boxes have positive width and height. Paths need at least two points and cubic curves require four. Palette slots are integers from 0 through 7. A scene stores a viewBox, revision and nested vector layers.

The production validator also checks references and family semantics. Its default limits are 10,000 components, 50,000 connections, 1,000 ports per component, 5,000 assets, 100,000 characters per text value and 64 MiB of serialized data. Use `ValidationOptions` for host limits. Open extension records can contain arbitrary JSON subject to their declared schema.

## Object field catalog

Choose a family to inspect `components[i].data.objects[j]`. Each object also needs `id` and `type`. The table reads the same schema used by validation. Dash marks indicate no additional range restriction.
