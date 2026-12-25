import { defineFamilySpec, ot, s, n, nl, sl, r, e } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "radar",
  label: "Radar",
  editModel: "D",
  libraryGroup: { id: "radar", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "Capabilities" },
    }),
    ot("axis", {
      fields: Object.freeze([s("name"), n("max", { min: 0 })]),
      fixture: { name: "Speed", max: 100 },
    }),
    ot("curve", {
      fields: Object.freeze([s("name"), nl("values", { minItems: 3 })]),
      fixture: { name: "Product A", values: Object.freeze([80, 65, 90]) },
    }),
    ot("multiple-curves", {
      fields: Object.freeze([sl("curveIds", { minItems: 1 })]),
      references: Object.freeze([
        r("curveIds", Object.freeze(["curve"]), { many: true }),
      ]),
      fixture: { curveIds: Object.freeze(["curve"]) },
    }),
    ot("graticule", {
      fields: Object.freeze([e("value", Object.freeze(["circle", "polygon"]))]),
      fixture: { value: "polygon" },
    }),
    ot("max", {
      fields: Object.freeze([s("axisId"), n("value", { min: 0 })]),
      references: Object.freeze([r("axisId", Object.freeze(["axis"]))]),
      fixture: { axisId: "axis", value: 100 },
    }),
  ]),
});
