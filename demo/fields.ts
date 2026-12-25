import { graphSchema } from "@plotbear-labs/beargraph";
type Rule = {
  type?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  items?: Rule;
};
type FieldCase = {
  if: { properties: { type: { const: string } } };
  then: { properties: Record<string, Rule>; required?: string[] };
};
type Family = { properties: { objects: { items: { allOf?: FieldCase[] } } } };
function describe(rule: Rule) {
  if (rule.enum) return rule.enum.join(" · ");
  const range = [
    rule.minimum ?? rule.minLength ?? rule.minItems,
    rule.maximum ?? rule.maxLength ?? rule.maxItems,
  ];
  if (range[0] === undefined && range[1] === undefined) return "—";
  return (
    (range[0] === undefined
      ? "≤ " + range[1]
      : range[1] === undefined
        ? "≥ " + range[0]
        : range.join(" – ")) +
    (rule.type === "string" ? " chars" : rule.type === "array" ? " items" : "")
  );
}
export function fields() {
  const defs = (graphSchema as { $defs: Record<string, Family> }).$defs;
  const box = document.createElement("div"),
    pick = document.createElement("select"),
    table = document.createElement("table");
  box.className = "fields";
  pick.setAttribute("aria-label", "Diagram family");
  for (const key of Object.keys(defs)
    .filter((k) => k.startsWith("familyData_"))
    .sort())
    pick.append(new Option(key.slice(11), key));
  pick.value = "familyData_mindmap";
  const link = document.createElement("a");
  link.href = "./beargraph-v1.schema.json";
  link.textContent = "Open JSON Schema ↗";
  box.append(pick, link, table);
  function render() {
    table.replaceChildren();
    const head = table.createTHead().insertRow();
    for (const title of [
      "Object",
      "Field",
      "Type",
      "Required",
      "Range or choices",
    ]) {
      const th = document.createElement("th");
      th.textContent = title;
      head.append(th);
    }
    const body = table.createTBody();
    for (const rule of defs[pick.value].properties.objects.items.allOf ?? []) {
      for (const [key, value] of Object.entries(rule.then.properties)) {
        const row = body.insertRow();
        for (const text of [
          rule.if.properties.type.const,
          key,
          value.items ? value.items.type + "[]" : value.type,
          rule.then.required?.includes(key) ? "Yes" : "No",
          describe(value),
        ])
          row.insertCell().textContent = text ?? "";
      }
    }
  }
  pick.onchange = render;
  render();
  return box;
}
