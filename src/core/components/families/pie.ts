import { defineFamilySpec, ot, s, n, b } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "pie",
  label: "Pie",
  editModel: "D",
  libraryGroup: { id: "pie", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "Costs" },
    }),
    ot("slice", {
      fields: Object.freeze([s("label"), n("value", { min: 0 })]),
      fixture: { label: "Travel", value: 60 },
    }),
    ot("show-data", {
      fields: Object.freeze([b("enabled")]),
      fixture: { enabled: true },
    }),
  ]),
});
