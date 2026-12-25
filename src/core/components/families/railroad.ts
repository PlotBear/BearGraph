import { defineFamilySpec, ot, s, sl, r, n } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "railroad",
  label: "Railroad",
  editModel: "D",
  libraryGroup: { id: "railroad", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("grammar-rule", {
      fields: Object.freeze([s("name"), s("expression")]),
      fixture: { name: "value", expression: "terminal" },
    }),
    ot("terminal", {
      fields: Object.freeze([s("value")]),
      fixture: { value: '"text"' },
    }),
    ot("non-terminal", {
      fields: Object.freeze([s("name")]),
      fixture: { name: "value" },
    }),
    ot("choice", {
      fields: Object.freeze([s("ruleId"), sl("alternatives", { minItems: 1 })]),
      references: Object.freeze([r("ruleId", Object.freeze(["grammar-rule"]))]),
      fixture: {
        ruleId: "grammar-rule",
        alternatives: Object.freeze(["terminal", "non-terminal"]),
      },
    }),
    ot("repetition", {
      fields: Object.freeze([
        s("ruleId"),
        n("minimum", { integer: true, min: 0 }),
        n("maximum", { integer: true, min: 1 }),
      ]),
      references: Object.freeze([r("ruleId", Object.freeze(["grammar-rule"]))]),
      fixture: { ruleId: "grammar-rule", minimum: 0, maximum: 1 },
    }),
    ot("grouping", {
      fields: Object.freeze([s("ruleId"), s("label")]),
      references: Object.freeze([r("ruleId", Object.freeze(["grammar-rule"]))]),
      fixture: { ruleId: "grammar-rule", label: "group" },
    }),
  ]),
});
