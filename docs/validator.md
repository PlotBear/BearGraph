# Validator API

## Checking a document

Use `GraphValidator.validate(input)` for a parsed SDK document. It returns `valid` and `issues`. Every issue includes a machine-readable `code`, a field `path` and a human-readable `message`. Check the path before highlighting a field. A missing required property can point to a location that does not yet exist.

`GraphValidator.read(input)` returns the normalized value or throws `GraphError` with the same issues. Use `GraphDocument.parse(text)` for JSON text. These SDK entry points accept the old v1 format name and check the migrated document. Setters validate the completed document before committing it.

## Schema and references

The schema checks required fields, types, enum choices, lengths and numeric bounds. Reference checks cover duplicate identifiers, libraries, assets, parent cycles, ports, object references, owners and connection endpoints. Documents using the core library also pass through the component registry.

For canonical host documents use `validateBearGraph(input, options)`. The result contains `value` on success. Issues use `jsonPointer` for the field path. Pass a custom registry through options to resolve host definitions.

## Rendering errors

The optional geometry field is validated with the document. A valid document can still lack a required path, reference a stale vector scene or need a host layout provider. Handle render errors separately and keep the previous committed surface visible until new geometry is ready.
