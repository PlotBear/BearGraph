import { defineFamilySpec, ot, s, n, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "sankey",
  label: "Sankey",
  editModel: "D",
  libraryGroup: { id: "sankey", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("source", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "Electricity" },
    }),
    ot("target", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "Heat" },
    }),
    ot("value", {
      fields: Object.freeze([
        s("sourceId"),
        s("targetId"),
        n("value", { min: 0 }),
      ]),
      references: Object.freeze([
        r("sourceId", Object.freeze(["source", "shared-node"])),
        r("targetId", Object.freeze(["target", "shared-node"])),
      ]),
      fixture: { sourceId: "source", targetId: "target", value: 27.14 },
    }),
    ot("shared-node", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "Grid" },
    }),
  ]),
});
