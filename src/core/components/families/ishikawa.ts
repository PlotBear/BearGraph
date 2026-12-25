import { defineFamilySpec, ot, s, n, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "ishikawa",
  label: "Ishikawa",
  editModel: "C",
  libraryGroup: { id: "ishikawa", label: "鱼骨图" },
  objectTypes: Object.freeze([
    ot("problem", {
      fields: Object.freeze([
        s("label"),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { label: "Late release", order: 0 },
    }),
    ot("cause-group", {
      fields: Object.freeze([
        s("problemId"),
        s("label"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("problemId", Object.freeze(["problem"]))]),
      fixture: { problemId: "problem", label: "People", order: 0 },
    }),
    ot("cause", {
      fields: Object.freeze([
        s("groupId"),
        s("label"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("groupId", Object.freeze(["cause-group", "nested-cause-group"])),
      ]),
      fixture: { groupId: "cause-group", label: "Missing review", order: 0 },
    }),
    ot("nested-cause-group", {
      fields: Object.freeze([
        s("causeId"),
        s("label"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("causeId", Object.freeze(["cause"]))]),
      fixture: { causeId: "cause", label: "Process", order: 0 },
    }),
  ]),
});
