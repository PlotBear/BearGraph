import fs from "node:fs";
import { FAMILY_DEFINITION_ENTRIES } from "../dist/core/components/families/index.js";
import { DIAGRAM_THEMES } from "../dist/core/domain/diagram-themes.js";
import { MINDMAP_SHAPES } from "../dist/core/domain/mindmap-shapes.js";
const path = "src/spec/schema.json";
const schema = JSON.parse(fs.readFileSync(path, "utf8"));
const defs = schema.$defs;
const text = (f) => ({
  type: "string",
  minLength: f.allowEmpty ? 0 : 1,
  maxLength: f.maxLength ?? 100000,
});
function field(f) {
  switch (f.kind) {
    case "string":
      return text(f);
    case "boolean":
      return { type: "boolean" };
    case "enum":
      return { type: "string", enum: [...new Set(f.values)] };
    case "number":
      return {
        type: f.integer ? "integer" : "number",
        minimum: f.min,
        maximum: f.max,
      };
    case "string-list":
    case "number-list":
      return {
        type: "array",
        minItems: f.minItems ?? 0,
        maxItems: f.maxItems ?? 10000,
        items: f.kind === "string-list" ? text(f) : { type: "number" },
      };
    default:
      throw Error(f.kind);
  }
}
let count = 0,
  types = 0;
for (const { id, spec } of FAMILY_DEFINITION_ENTRIES) {
  const family = defs["familyData_" + id];
  family.$comment =
    "Field constraints follow the component registry. Reference integrity is checked at runtime.";
  const items = family.properties.objects.items;
  const rules = spec.objectTypes.map(({ type, fields }) => {
    const properties = Object.fromEntries(
      fields.map((f) => [f.name, field(f)]),
    );
    const required = fields.filter((f) => !f.optional).map((f) => f.name);
    if (id === "mindmap" && properties.shape)
      properties.shape = {
        type: "string",
        enum: [...MINDMAP_SHAPES, "rounded", "roundedRect", "task", "refdoc"],
      };
    count += fields.length;
    types++;
    return {
      if: { properties: { type: { const: type } } },
      then: { properties, ...(required.length ? { required } : {}) },
    };
  });
  if (rules.length) items.allOf = rules;
}
defs.diagramTheme.properties.id = {
  type: "string",
  anyOf: [
    { enum: DIAGRAM_THEMES.map((t) => t.id) },
    { pattern: "^custom:[a-f0-9]{6}:[^:]{1,240}(:[a-f0-9]{42})?$" },
  ],
};
const { objects, ...styles } = defs.componentStyle.properties;
defs.objectStyle = {
  type: "object",
  properties: styles,
  additionalProperties: { $ref: "#/$defs/jsonValue" },
};
objects.additionalProperties = { $ref: "#/$defs/objectStyle" };
const output = JSON.stringify(schema, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (fs.readFileSync(path, "utf8") !== output)
    throw Error("Run npm run schema");
} else fs.writeFileSync(path, output);
console.log(
  FAMILY_DEFINITION_ENTRIES.length,
  "families",
  types,
  "object types",
  count,
  "fields",
);
