import { defineFamilySpec, ot, s, n, b, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "treeview",
  label: "TreeView",
  editModel: "C",
  libraryGroup: { id: "treeview", label: "树视图" },
  objectTypes: Object.freeze([
    ot("directory", {
      fields: Object.freeze([
        s("label"),
        s("parentId", { optional: true }),
        n("order", { integer: true, min: 0 }),
        b("collapsed", { optional: true }),
        s("description", { optional: true }),
        s("icon", { optional: true }),
        s("cssClass", { optional: true }),
      ]),
      references: Object.freeze([r("parentId", Object.freeze(["directory"]))]),
      fixture: { label: "src", parentId: "directory", order: 0 },
    }),
    ot("file", {
      fields: Object.freeze([
        s("label"),
        s("parentId", { optional: true }),
        n("order", { integer: true, min: 0 }),
        b("collapsed", { optional: true }),
        s("description", { optional: true }),
        s("icon", { optional: true }),
        s("cssClass", { optional: true }),
      ]),
      references: Object.freeze([r("parentId", Object.freeze(["directory"]))]),
      fixture: {
        label: "index.js",
        parentId: "directory",
        order: 0,
        collapsed: false,
      },
    }),
    ot("box-drawing-tree", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "├── src/" },
    }),
  ]),
});
