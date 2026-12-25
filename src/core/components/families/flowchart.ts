import { defineFamilySpec, ot, s, e, n, r } from "./schema-helpers.js";
import { semanticShapesForFamilyKind } from "../../domain/semantic-identity.js";

export const familySpec = defineFamilySpec({
  family: "flowchart",
  label: "Flowchart",
  editModel: "N",
  libraryGroup: { id: "flow", label: "流程图" },
  objectTypes: Object.freeze([
    ot("node", {
      fields: Object.freeze([
        s("label", { allowEmpty: true }),
        e("labelType", ["text", "markdown"], { optional: true }),
        e("shape", semanticShapesForFamilyKind("flowchart", "node"), {
          optional: true,
        }),
        s("customShapeId", { optional: true, editorOnly: true }),
        s("imageMimeType", { optional: true, editorOnly: true }),
        n("imageWidth", {
          optional: true,
          min: Number.MIN_VALUE,
          editorOnly: true,
        }),
        n("imageHeight", {
          optional: true,
          min: Number.MIN_VALUE,
          editorOnly: true,
        }),
        s("icon", { optional: true }),
        s("img", { optional: true, maxLength: 8192 }),
        e("form", ["square", "circle", "rounded"], { optional: true }),
        e("pos", ["t", "b"], { optional: true }),
        n("w", { optional: true, min: Number.MIN_VALUE }),
        n("h", { optional: true, min: Number.MIN_VALUE }),
        e("constraint", ["on", "off"], { optional: true }),
      ]),
      fixture: { label: "Start", shape: "rect" },
    }),
    ot("subgraph", {
      fields: Object.freeze([
        s("label"),
        e("direction", ["TB", "BT", "LR", "RL"], { optional: true }),
      ]),
      fixture: { label: "Release" },
    }),
    ot("class-style", {
      // 编辑器托管的样式元数据（nonInsertable）：Mermaid 语法里没有对应对象，
      // 全部字段标为 editorOnly，T55 审计不计入「Mermaid 产不出」差集。
      fields: Object.freeze([
        s("className", { editorOnly: true }),
        s("fill", { editorOnly: true }),
        s("stroke", { editorOnly: true }),
        n("strokeWidth", { min: 0, editorOnly: true }),
      ]),
      fixture: {
        className: "success",
        fill: "#dcfce7",
        stroke: "#16a34a",
        strokeWidth: 1,
      },
    }),
    ot("click-link", {
      fields: Object.freeze([
        s("nodeId"),
        s("url"),
        s("tooltip", { optional: true }),
      ]),
      references: Object.freeze([r("nodeId", Object.freeze(["node"]))]),
      fixture: {
        nodeId: "node",
        url: "https://mermaid.js.org/",
        tooltip: "Docs",
      },
    }),
  ]),
  metadataObjects: Object.freeze(["click-link", "class-style"]),
});
