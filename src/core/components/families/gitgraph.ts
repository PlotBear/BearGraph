import { defineFamilySpec, ot, n, s, sl, e, b, r } from "./schema-helpers.js";

export const familySpec = defineFamilySpec({
  family: "gitgraph",
  label: "GitGraph",
  editModel: "D",
  libraryGroup: { id: "gitgraph", label: "Git 图" },
  objectTypes: Object.freeze([
    ot("commit", {
      fields: Object.freeze([
        n("commandOrder", { integer: true, min: 0, optional: true }),
        s("message", { optional: true }),
        s("commitId"),
        s("branch"),
        sl("tags"),
        sl("parentIds"),
        s("cherryPickParentId", { optional: true }),
        n("order", { integer: true, min: 0 }),
        e(
          "commitType",
          Object.freeze([
            "normal",
            "reverse",
            "highlight",
            "merge",
            "cherry-pick",
          ]),
        ),
        b("customId"),
        e("customType", Object.freeze(["normal", "reverse", "highlight"]), {
          optional: true,
        }),
      ]),
      fixture: {
        message: "Initial commit",
        commitId: "abc123",
        branch: "main",
        tags: Object.freeze(["v1"]),
        parentIds: Object.freeze([]),
        order: 0,
        commitType: "normal",
        customId: true,
      },
    }),
    ot("branch", {
      fields: Object.freeze([
        n("commandOrder", { integer: true, min: 0, optional: true }),
        s("name"),
        n("order", { integer: true, min: 0 }),
      ]),
      fixture: { name: "main", order: 0 },
    }),
    ot("merge", {
      fields: Object.freeze([
        s("sourceBranch"),
        s("targetBranch"),
        s("commitId"),
        n("order", { integer: true, min: 0 }),
      ]),
      references: Object.freeze([
        r("sourceBranch", Object.freeze(["branch"])),
        r("targetBranch", Object.freeze(["branch"])),
        r("commitId", Object.freeze(["commit"])),
      ]),
      fixture: {
        sourceBranch: "branch",
        targetBranch: "branch",
        commitId: "commit",
        order: 0,
      },
    }),
    ot("commit-id", {
      fields: Object.freeze([s("value"), s("short")]),
      fixture: { value: "abc123", short: "abc123" },
    }),
    ot("tag", {
      fields: Object.freeze([s("name"), s("commitId")]),
      references: Object.freeze([r("commitId", Object.freeze(["commit"]))]),
      fixture: { name: "v1", commitId: "commit" },
    }),
    ot("checkout", {
      fields: Object.freeze([
        n("commandOrder", { integer: true, min: 0, optional: true }),
        s("branchId"),
      ]),
      references: Object.freeze([r("branchId", Object.freeze(["branch"]))]),
      fixture: { branchId: "branch" },
    }),
    ot("options", {
      fields: Object.freeze([
        b("showBranches", { optional: true }),
        b("showCommitLabel", { optional: true }),
      ]),
      fixture: { showBranches: true, showCommitLabel: true },
    }),
    ot("highlight", {
      fields: Object.freeze([sl("commitIds", { minItems: 1 })]),
      references: Object.freeze([
        r("commitIds", Object.freeze(["commit"]), { many: true }),
      ]),
      fixture: { commitIds: Object.freeze(["commit"]) },
    }),
  ]),
});
