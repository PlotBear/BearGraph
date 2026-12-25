import { defineFamilySpec, ot, e, s, sl, r } from "./schema-helpers.js";
import { semanticShapesForFamilyKind } from "../../domain/semantic-identity.js";

export const familySpec = defineFamilySpec({
  family: "swimlanes",
  label: "Swimlanes",
  editModel: "C",
  libraryGroup: { id: "swimlane", label: "泳道图" },
  objectTypes: Object.freeze([
    ot("lane", {
      fields: Object.freeze([
        e("orientation", Object.freeze(["horizontal", "vertical"])),
        s("title"),
        sl("nodeIds"),
      ]),
      references: Object.freeze([
        r("nodeIds", Object.freeze(["node"]), { many: true }),
      ]),
      fixture: {
        orientation: "horizontal",
        title: "Customer",
        nodeIds: Object.freeze(["node"]),
      },
    }),
    ot("node", {
      fields: Object.freeze([
        s("label"),
        s("laneId"),
        // 形状词汇必须与 Mermaid 一致（官方语法 `A[label]`/`A{label}`/`A[/label/]`
        // 即 rect/diamond/parallelogram）。编辑器不得自造 process/decision 之类
        // 只在 UI 里存在的 id，否则 Mermaid 导入产不出、导出对不上。
        e("shape", semanticShapesForFamilyKind("flowchart", "node")),
      ]),
      references: Object.freeze([r("laneId", Object.freeze(["lane"]))]),
      fixture: { label: "Browse", laneId: "lane", shape: "rect" },
    }),
    ot("edge", {
      fields: Object.freeze([
        s("sourceId"),
        s("targetId"),
        // 该方言的边语法没有标签形式（实验：加 `: label` 会生成另一个对象类型，
        // 而不是设置 label）。标签由编辑器补，Mermaid 侧读不到。
        s("label", { optional: true, editorOnly: true }),
        e("sourcePort", ["left", "right", "top", "bottom"], {
          optional: true,
          editorOnly: true,
        }),
        e("targetPort", ["left", "right", "top", "bottom"], {
          optional: true,
          editorOnly: true,
        }),
      ]),
      references: Object.freeze([
        r("sourceId", Object.freeze(["node", "standalone-node"])),
        r("targetId", Object.freeze(["node", "standalone-node"])),
      ]),
      fixture: { sourceId: "node", targetId: "node" },
    }),
    ot("standalone-node", {
      fields: Object.freeze([
        s("label"),
        e("shape", semanticShapesForFamilyKind("flowchart", "node"), {
          optional: true,
        }),
      ]),
      fixture: { label: "Invoice" },
    }),
  ]),
});
