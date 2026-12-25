import { defineFamilySpec, ot, s, n, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "timeline",
  label: "Timeline",
  editModel: "C",
  libraryGroup: { id: "timeline", label: "时间线" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "Release history" },
    }),
    ot("section", {
      fields: Object.freeze([
        s("title"),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { title: "2024", order: 0 },
    }),
    ot("period", {
      fields: Object.freeze([
        s("label"),
        s("sectionId", { optional: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("sectionId", Object.freeze(["section"]))]),
      fixture: { label: "Q1", sectionId: "section", order: 0 },
    }),
    ot("event", {
      fields: Object.freeze([
        s("periodId"),
        s("label"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("periodId", Object.freeze(["period"]))]),
      fixture: { periodId: "period", label: "Research", order: 0 },
    }),
  ]),
});
