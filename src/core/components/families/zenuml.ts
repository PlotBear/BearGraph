import { defineFamilySpec, ot, s, e, r, b } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "zenuml",
  label: "ZenUML",
  editModel: "C",
  libraryGroup: { id: "zenuml", label: "时序图" },
  objectTypes: Object.freeze([
    ot("participant", {
      fields: Object.freeze([s("label")]),
      fixture: { label: "Alice" },
    }),
    ot("alias", {
      fields: Object.freeze([s("alias"), s("label")]),
      fixture: { alias: "A", label: "Alice" },
    }),
    ot("message", {
      fields: Object.freeze([
        s("fromId"),
        s("toId"),
        s("text"),
        s("parentId", { optional: true }),
        e("branch", ["then", "else"], { optional: true }),
      ]),
      references: Object.freeze([
        r("fromId", Object.freeze(["participant", "alias"])),
        r("toId", Object.freeze(["participant", "alias"])),
        r("parentId", Object.freeze(["nested-block", "conditional"])),
      ]),
      fixture: { fromId: "participant", toId: "alias", text: "Hello" },
    }),
    ot("sync-call", {
      fields: Object.freeze([
        s("fromId", { optional: true }),
        s("toId"),
        s("label"),
        s("parentId", { optional: true }),
        e("branch", ["then", "else"], { optional: true }),
      ]),
      references: Object.freeze([
        r("fromId", Object.freeze(["participant", "alias"])),
        r("toId", Object.freeze(["participant", "alias"])),
        r("parentId", Object.freeze(["nested-block", "conditional"])),
      ]),
      fixture: { fromId: "participant", toId: "alias", label: "Authorize()" },
    }),
    ot("nested-block", {
      fields: Object.freeze([s("label"), s("parentId", { optional: true })]),
      references: Object.freeze([r("parentId", Object.freeze(["sync-call"]))]),
      fixture: { label: "Authorize", parentId: "sync-call" },
    }),
    ot("conditional", {
      fields: Object.freeze([
        s("expression"),
        s("parentId", { optional: true }),
        e("branch", ["then", "else"], { optional: true }),
        b("hasElse", { optional: true }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["nested-block", "conditional"])),
      ]),
      fixture: { expression: "approved", parentId: "nested-block" },
    }),
    ot("return", {
      fields: Object.freeze([
        s("text"),
        s("parentId", { optional: true }),
        s("fromId", { optional: true }),
        s("toId", { optional: true }),
        s("callId", { optional: true }),
        e("branch", ["then", "else"], { optional: true }),
        e("replyStyle", ["arrow"], { optional: true }),
      ]),
      references: Object.freeze([
        r("parentId", Object.freeze(["conditional", "nested-block"])),
        r("fromId", Object.freeze(["participant", "alias"])),
        r("toId", Object.freeze(["participant", "alias"])),
        r("callId", Object.freeze(["sync-call"])),
      ]),
      fixture: { text: "receipt", parentId: "conditional" },
    }),
  ]),
});
