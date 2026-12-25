import { defineFamilySpec, ot, s, n, nl, sl } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "xychart",
  label: "XY Chart",
  editModel: "D",
  libraryGroup: { id: "xychart", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "An Example Chart" },
    }),
    ot("axis", {
      fields: Object.freeze([s("name"), n("minimum"), n("maximum")]),
      fixture: { name: "Revenue", minimum: 0, maximum: 11000 },
    }),
    ot("bar", {
      fields: Object.freeze([
        nl("values", { minItems: 1 }),
        s("label", { optional: true, editorOnly: true }),
      ]),
      fixture: { values: Object.freeze([5000, 6000, 7500]) },
    }),
    ot("line", {
      fields: Object.freeze([
        sl("categories", { minItems: 1 }),
        nl("values", { minItems: 1 }),
        // Mermaid 的 `line [v1, v2]` 没有标签语法；需要名字的线走独立的
        // `named-line` 类型（`name` 字段）。这里的 label 是编辑器补的图例文字。
        s("label", { optional: true, editorOnly: true }),
      ]),
      fixture: {
        categories: Object.freeze(["jan", "feb", "mar"]),
        values: Object.freeze([5000, 6000, 7500]),
        label: "avg",
      },
    }),
    ot("named-line", {
      fields: Object.freeze([s("name"), nl("values", { minItems: 1 })]),
      fixture: { name: "p95", values: Object.freeze([112.2, 75.3, 103]) },
    }),
    ot("x-axis", {
      fields: Object.freeze([
        sl("categories", { minItems: 1 }),
        s("title", { optional: true }),
      ]),
      fixture: {
        categories: Object.freeze(["90d", "60d", "30d"]),
        title: "Window",
      },
    }),
    ot("y-axis", {
      fields: Object.freeze([
        s("title", { allowEmpty: true }),
        n("minimum"),
        n("maximum"),
      ]),
      fixture: { title: "Seconds", minimum: 0, maximum: 198.2 },
    }),
  ]),
});
