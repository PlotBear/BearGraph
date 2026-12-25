import { defineFamilySpec, ot, s, n, r, e } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "kanban",
  label: "Kanban",
  editModel: "C",
  libraryGroup: { id: "kanban", label: "看板" },
  objectTypes: Object.freeze([
    ot("column", {
      fields: Object.freeze([
        s("title"),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { title: "Todo", order: 0 },
    }),
    ot("card", {
      fields: Object.freeze([
        s("columnId"),
        s("title"),
        // 官方 kanban parser 的卡片只暴露 label/priority/assigned/ticket 等元数据，
        // 没有 description 字段（probe: getData.nodes[str] 无 description 键）。
        // 卡片正文就是 label；description 是编辑器补的副标题。
        s("description", {
          optional: true,
          editorOnly: true,
          reset: { category: "content", policy: "preserve" },
        }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("columnId", Object.freeze(["column"]))]),
      fixture: {
        columnId: "column",
        title: "Design",
        description: "Draft the design",
        order: 0,
      },
    }),
    ot("metadata-assignee", {
      fields: Object.freeze([
        s("cardId"),
        s("value"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("cardId", Object.freeze(["card"]))]),
      fixture: { cardId: "card", value: "Ada", order: 0 },
    }),
    ot("metadata-priority", {
      fields: Object.freeze([
        s("cardId"),
        // Lowercase/urgent are legacy read compatibility only; never emit/map silently.
        e(
          "level",
          Object.freeze([
            "Very Low",
            "Low",
            "Medium",
            "High",
            "Very High",
            "low",
            "medium",
            "high",
            "urgent",
          ]),
        ),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("cardId", Object.freeze(["card"]))]),
      fixture: { cardId: "card", level: "High", order: 0 },
    }),
    ot("metadata-ticket", {
      fields: Object.freeze([
        s("cardId"),
        s("ticket"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("cardId", Object.freeze(["card"]))]),
      fixture: { cardId: "card", ticket: "ABC-1", order: 0 },
    }),
  ]),
});
