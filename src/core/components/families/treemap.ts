import { defineFamilySpec, ot, s, r, n } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "treemap",
  label: "Treemap",
  editModel: "D",
  libraryGroup: { id: "treemap", label: "高级组件" },
  objectTypes: Object.freeze([
    // Official source title, retained as authored content through canonical save.
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "Portfolio" },
    }),
    ot("branch", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "Category A" },
    }),
    ot("nested-branch", {
      fields: Object.freeze([s("label"), s("parentId", { optional: true })]),
      references: Object.freeze([
        r("parentId", Object.freeze(["branch", "nested-branch"])),
      ]),
      fixture: { label: "Electronics", parentId: "branch" },
    }),
    ot("leaf-value", {
      fields: Object.freeze([
        s("label"),
        n("value", { min: 0 }),
        s("branchId"),
      ]),
      references: Object.freeze([
        r("branchId", Object.freeze(["branch", "nested-branch"])),
      ]),
      fixture: { label: "Phones", value: 50, branchId: "nested-branch" },
    }),
  ]),
});
