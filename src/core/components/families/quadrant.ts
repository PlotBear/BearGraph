import { defineFamilySpec, ot, s, n, e, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "quadrant",
  label: "Quadrant",
  editModel: "D",
  libraryGroup: { id: "quadrant", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("title", {
      fields: Object.freeze([s("text")]),
      fixture: { text: "Priority" },
    }),
    ot("axis", {
      fields: Object.freeze([
        s("name"),
        n("minimum"),
        n("maximum"),
        e("orientation", Object.freeze(["x", "y"])),
      ]),
      fixture: { name: "Effort", minimum: 0, maximum: 100, orientation: "x" },
    }),
    ot("quadrant", {
      fields: Object.freeze([
        s("name"),
        e(
          "position",
          Object.freeze([
            "top-left",
            "top-right",
            "bottom-left",
            "bottom-right",
          ]),
        ),
      ]),
      fixture: { name: "Do first", position: "top-right" },
    }),
    ot("point", {
      fields: Object.freeze([
        s("label"),
        n("x", { reset: { category: "content", policy: "preserve" } }),
        n("y", { reset: { category: "content", policy: "preserve" } }),
        // 象限图的点由 x/y 两个轴共同定位，Mermaid 语法 `Name: [x, y]` 里
        // 没有"属于哪个轴"的概念；axisId 是编辑器侧的单轴关联。
        s("axisId", {
          optional: true,
          editorOnly: true,
          reset: { category: "structure", policy: "preserve" },
        }),
      ]),
      references: Object.freeze([r("axisId", Object.freeze(["axis"]))]),
      fixture: { label: "Feature A", x: 25, y: 75, axisId: "axis" },
    }),
  ]),
});
