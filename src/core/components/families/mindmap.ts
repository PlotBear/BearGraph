import { defineFamilySpec, ot, s, n, b, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "mindmap",
  label: "Mindmap",
  editModel: "C",
  libraryGroup: { id: "mindmap", label: "思维导图" },
  objectTypes: Object.freeze([
    ot("root", {
      fields: Object.freeze([
        s("label"),
        n("order", { integer: true, min: 0 }),
        b("collapsed", { optional: true }),
        s("shape"),
        s("icon", { optional: true }),
        s("cssClass", { optional: true }),
      ]),
      fixture: { label: "Root", order: 0, shape: "circle" },
    }),
    ot("branch", {
      fields: Object.freeze([
        s("parentId"),
        s("label"),
        n("order", { integer: true, min: 0 }),
        b("collapsed", { optional: true }),
        s("shape"),
        s("icon", { optional: true }),
        s("cssClass", { optional: true }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["root", "branch"])),
      ]),
      fixture: {
        parentId: "root",
        label: "Branch",
        order: 0,
        shape: "default",
      },
    }),
    ot("leaf", {
      fields: Object.freeze([
        s("parentId"),
        s("label"),
        n("order", { integer: true, min: 0 }),
        b("collapsed", { optional: true }),
        s("shape"),
        s("icon", { optional: true }),
        s("cssClass", { optional: true }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["root", "branch"])),
      ]),
      fixture: {
        parentId: "branch",
        label: "Leaf",
        order: 0,
        shape: "default",
      },
    }),
  ]),
});
