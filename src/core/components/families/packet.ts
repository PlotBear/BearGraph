import { defineFamilySpec, ot, s, n, sl, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "packet",
  label: "Packet",
  editModel: "D",
  libraryGroup: { id: "packet", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "TCP Header" },
    }),
    ot("bit-field", {
      fields: Object.freeze([
        s("name"),
        n("start", { integer: true, min: 0 }),
        n("end", { integer: true, min: 0 }),
      ]),
      fixture: { name: "source", start: 0, end: 15 },
    }),
    ot("multi-field-layout", {
      fields: Object.freeze([sl("fieldIds", { minItems: 1 })]),
      references: Object.freeze([
        r("fieldIds", Object.freeze(["bit-field"]), { many: true }),
      ]),
      fixture: { fieldIds: Object.freeze(["bit-field"]) },
    }),
  ]),
});
