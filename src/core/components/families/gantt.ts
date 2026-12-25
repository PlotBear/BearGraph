import { defineFamilySpec, ot, s, n, b, sl, e, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "gantt",
  label: "Gantt",
  editModel: "C",
  libraryGroup: { id: "gantt", label: "高级组件" },
  objectTypes: Object.freeze([
    ot("section", {
      fields: Object.freeze([
        // Official Gantt permits tasks before the first named section.
        s("title", { allowEmpty: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { title: "Section", order: 0 },
    }),
    ot("task", {
      fields: Object.freeze([
        s("sectionId"),
        s("label"),
        s("startTime"),
        s("activeStartTime", { optional: true, editorOnly: true }),
        s("endTime"),
        b("fixedEnd", { optional: true }),
        b("implicitStart", { optional: true }),
        sl("untilTaskIds", { optional: true }),
        b("vert", { optional: true }),
        s("duration"),
        n("progress", { min: 0, max: 100 }),
        e("status", Object.freeze(["planned", "active", "done", "critical"])),
        s("dependsOnTaskId", { optional: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("sectionId", Object.freeze(["section"])),
        r("dependsOnTaskId", Object.freeze(["task", "milestone"])),
        r("untilTaskIds", Object.freeze(["task", "milestone"]), { many: true }),
      ]),
      fixture: {
        sectionId: "section",
        label: "Design",
        startTime: "2014-01-01T00:00:00.000Z",
        endTime: "2014-01-31T00:00:00.000Z",
        duration: "P30D",
        progress: 40,
        status: "active",
        order: 0,
      },
    }),
    ot("date-format", {
      fields: Object.freeze([
        s("pattern"),
        sl("includes", { optional: true }),
        b("inclusiveEndDates", { optional: true }),
        s("axisFormat", { optional: true }),
        s("tickInterval", { optional: true }),
        b("topAxis", { optional: true }),
        s("todayMarker", { optional: true }),
        s("weekday", { optional: true }),
        s("weekend", { optional: true }),
      ]),
      fixture: { pattern: "YYYY-MM-DD" },
    }),
    ot("dependency", {
      fields: Object.freeze([
        s("taskId"),
        s("dependsOnTaskId"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("taskId", Object.freeze(["task", "milestone"])),
        r("dependsOnTaskId", Object.freeze(["task", "milestone"])),
      ]),
      fixture: { taskId: "task", dependsOnTaskId: "task", order: 0 },
    }),
    ot("milestone", {
      fields: Object.freeze([
        s("sectionId"),
        s("label"),
        s("date"),
        s("endTime", { optional: true }),
        s("duration", { optional: true }),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([r("sectionId", Object.freeze(["section"]))]),
      fixture: {
        sectionId: "section",
        label: "Launch",
        date: "2014-02-01",
        order: 0,
      },
    }),
    ot("critical-task", {
      fields: Object.freeze([
        s("taskId"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("taskId", Object.freeze(["task", "milestone"])),
      ]),
      fixture: { taskId: "task", order: 0 },
    }),
    ot("exclude", {
      fields: Object.freeze([s("rule"), n("order", { integer: true, min: 0 })]),
      fixture: { rule: "weekends", order: 0 },
    }),
  ]),
});
