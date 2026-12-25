import { defineFamilySpec, ot, s, e, b } from "./schema-helpers.js";
import { USECASE_ACTOR_TYPES } from "../../domain/usecase-actor.js";

export const familySpec = defineFamilySpec({
  family: "usecase",
  label: "Use Case",
  editModel: "N",
  libraryGroup: { id: "usecase", label: "用例图" },
  objectTypes: Object.freeze([
    ot("actor", {
      fields: Object.freeze([
        // Mermaid 12.2.0 renders actor User("``") with an empty label.
        // Keep the field required and string-typed, without substituting its id.
        s("label", { allowEmpty: true }),
        e("labelType", ["text", "markdown"], { optional: true }),
        s("labelEntities", {
          optional: true,
          reset: { category: "content", policy: "preserve" },
        }),
        e("actorType", USECASE_ACTOR_TYPES, { optional: true }),
        b("business", { optional: true }),
        s("stereotype", { optional: true }),
        s("icon", { optional: true }),
      ]),
      fixture: { label: "Customer" },
    }),
    ot("usecase", {
      fields: Object.freeze([
        s("label"),
        e("useCaseShape", ["ellipse", "rect"], { optional: true }),
        b("business", { optional: true }),
        s("stereotype", { optional: true }),
        e("labelType", ["text", "markdown"], { optional: true }),
        s("labelEntities", {
          optional: true,
          reset: { category: "content", policy: "preserve" },
        }),
      ]),
      fixture: { label: "Checkout" },
    }),
    ot("note", {
      fields: Object.freeze([
        s("label"),
        s("noteTarget", { optional: true }),
        e("labelType", ["text", "markdown"], { optional: true }),
        s("labelEntities", {
          optional: true,
          reset: { category: "content", policy: "preserve" },
        }),
      ]),
      fixture: { label: "Help", noteTarget: "Checkout" },
    }),
    ot("json", {
      fields: Object.freeze([
        s("label"),
        s("jsonRows"),
        s("jsonValue", { optional: true }),
      ]),
      fixture: { label: "Payload", jsonRows: '[{"key":"count","value":"1"}]' },
    }),
    ot("system-boundary", {
      fields: Object.freeze([
        s("title"),
        s("boundaryType", { optional: true }),
      ]),
      fixture: { title: "Order system", boundaryType: "system" },
    }),
    ot("standalone-boundary", {
      // Mermaid usecase-beta 只有 `systemBoundary ... end`，没有"独立边界"语法；
      // parser 只会产出 boundaryType=system 的 system-boundary。
      // 仅兼容历史显式数据；新作者目录不提供独立边界，不能算作官方图元。
      fields: Object.freeze([
        s("title", { editorOnly: true }),
        s("boundaryType", { optional: true, editorOnly: true }),
      ]),
      fixture: { title: "Fulfilment", boundaryType: "standalone" },
    }),
  ]),
});
