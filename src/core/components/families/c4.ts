import { defineFamilySpec, ot, s, e, r } from "./schema-helpers.js";

const authorFields = [
  "shape",
  "sprite",
  "tags",
  "link",
  "bgColor",
  "fontColor",
  "borderColor",
  "shadowing",
  "legendText",
  "legendSprite",
].map((name) => s(name, { optional: true }));

export const familySpec = defineFamilySpec({
  family: "c4",
  label: "C4",
  editModel: "N",
  libraryGroup: { id: "c4", label: "C4" },
  objectTypes: Object.freeze([
    ot("person", {
      fields: Object.freeze([
        ...authorFields,
        s("label"),
        s("description", { optional: true }),
        s("c4Type", { optional: true }),
        s("technology", { optional: true }),
      ]),
      fixture: { label: "Customer", description: "Uses the bank" },
    }),
    ot("system", {
      fields: Object.freeze([
        ...authorFields,
        s("label"),
        s("description", { optional: true }),
        s("c4Type", { optional: true }),
        s("technology", { optional: true }),
      ]),
      fixture: { label: "Internet Banking", description: "Provides banking" },
    }),
    ot("enterprise-boundary", {
      fields: Object.freeze([
        ...authorFields,
        s("description", { optional: true }),
        e("nodeType", ["node", "nodeL", "nodeR"], { optional: true }),
        s("title"),
        s("boundaryType", { optional: true }),
      ]),
      fixture: { title: "Bank", boundaryType: "enterprise" },
    }),
    ot("system-db", {
      fields: Object.freeze([
        ...authorFields,
        s("label"),
        s("description", { optional: true }),
        s("c4Type", { optional: true }),
        s("technology", { optional: true }),
      ]),
      fixture: { label: "Mainframe", description: "Stores records" },
    }),
    ot("style", {
      // 编辑器托管的样式元数据：Mermaid C4 语法无对应对象，字段标为 editorOnly。
      fields: Object.freeze([
        s("elementId", { editorOnly: true }),
        s("fill", { editorOnly: true }),
        s("stroke", { editorOnly: true }),
      ]),
      references: Object.freeze([
        r("elementId", Object.freeze(["person", "system", "system-db"])),
      ]),
      fixture: { elementId: "person", fill: "grey", stroke: "#333333" },
    }),
  ]),
});
