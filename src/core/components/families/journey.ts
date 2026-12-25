import { defineFamilySpec, ot, s, n, sl, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "journey",
  label: "User Journey",
  editModel: "C",
  libraryGroup: { id: "journey", label: "用户旅程" },
  objectTypes: Object.freeze([
    ot("section", {
      fields: Object.freeze([
        s("title"),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { title: "Discover", order: 0 },
    }),
    ot("actor", {
      fields: Object.freeze([
        s("label"),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { label: "Customer", order: 0 },
    }),
    ot("task", {
      fields: Object.freeze([
        s("sectionId"),
        s("actorId"),
        sl("actorIds", { minItems: 1, maxItems: 100 }),
        s("label"),
        n("score", { min: 0, max: 5 }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("sectionId", Object.freeze(["section"])),
        r("actorId", Object.freeze(["actor"])),
        r("actorIds", Object.freeze(["actor"]), { many: true }),
      ]),
      fixture: {
        sectionId: "section",
        actorId: "actor",
        actorIds: ["actor"],
        label: "Browse",
        score: 4,
        order: 0,
      },
    }),
    ot("score", {
      fields: Object.freeze([
        s("taskId"),
        n("value", { min: 0, max: 5 }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("taskId", Object.freeze(["task"]))]),
      fixture: { taskId: "task", value: 4, order: 0 },
    }),
  ]),
});
