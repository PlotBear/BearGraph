import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { type MermaidIdentityCollector } from "./emission-identity.js";
import { type GitgraphIdentityLocator } from "./gitgraph-emission-types.js";

type Row = Readonly<Record<string, unknown>>;

const record = (value: unknown): value is Row =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function fail(reason: string): never {
  throw new TypeError("GITGRAPH_EMISSION_UNSUPPORTED: " + reason);
}

const text = (value: unknown): string =>
  typeof value === "string" ? value : fail("Missing semantic text.");

const list = (value: unknown): readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string")
    ? value
    : fail("Missing semantic list.");

// The ordinary slice refuses text that the official sanitizer/preprocessor
// would change. It never changes labels to manufacture an identity match.
const quoted = (value: unknown, allowEmpty = false): string => {
  const valueText = text(value);
  if ((!allowEmpty && !valueText) || /[\r\n"<>`]|#\w+;|&\w+;|ﬂ/.test(valueText))
    fail("Rich/escaped text needs its own verified slice.");
  return JSON.stringify(valueText);
};

const branchToken = (value: unknown): string => {
  const valueText = text(value);
  if (!/^[A-Za-z_][\w./-]*$/.test(valueText))
    fail("Non-simple branch name needs a quoted-statement slice.");
  if (
    [
      "commit",
      "branch",
      "checkout",
      "switch",
      "merge",
      "cherry-pick",
      "gitGraph",
      "order",
      "id",
      "tag",
      "type",
    ].includes(valueText)
  )
    fail("Reserved branch token.");
  return valueText;
};

const rank = (rows: readonly Row[], name: string): readonly Row[] => {
  const sorted = [...rows].sort((a, b) => Number(a.order) - Number(b.order));
  sorted.forEach((row, index) => {
    if (row.order !== index)
      fail(
        name + " order must preserve the imported complete ordinal sequence.",
      );
  });
  return sorted;
};

/** Called ONLY from EMITTERS.gitgraph in the existing sole writer. It simulates
 * branch heads and exact parent references; it never invents missing topology.
 * Non-drawable aliases refer to these same statements and never draw twice. */
export function emitGitgraphSource(
  graph: GraphJsonV1,
  root: GraphJsonV1["components"][number] | undefined,
  identity?: MermaidIdentityCollector,
): string[] {
  if (
    !root ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    root.kind !== "mermaid.gitgraph" ||
    root.semanticFamily !== "gitgraph" ||
    root.semanticKind !== "gitgraph" ||
    root.ports.length ||
    !Array.isArray(root.data.objects) ||
    !root.data.objects.every(record)
  )
    fail("One complete semantic GitGraph root is required.");
  const objects = root.data.objects as readonly Row[],
    byId = new Map<string, Row>();
  const allowed = new Set([
    "branch",
    "commit",
    "merge",
    "commit-id",
    "tag",
    "checkout",
    "options",
    "highlight",
  ]);
  for (const object of objects) {
    if (
      typeof object.id !== "string" ||
      !object.id ||
      byId.has(object.id) ||
      !allowed.has(String(object.type))
    )
      fail("Unknown/duplicate semantic object.");
    byId.set(object.id, object);
  }
  const ofType = (type: string) =>
    objects.filter((object) => object.type === type);
  const branches = rank(ofType("branch"), "Branch"),
    commits = rank(ofType("commit"), "Commit"),
    merges = rank(ofType("merge"), "Merge");
  if (!branches.length || !commits.length || ofType("options").length > 1)
    fail("Incomplete branch/commit/options membership.");
  const names = new Map(
    branches.map((branch) => [text(branch.id), branchToken(branch.name)]),
  );
  if (
    new Set(names.values()).size !== branches.length ||
    new Set(commits.map((commit) => commit.commitId)).size !== commits.length
  )
    fail("Duplicate native semantic names.");
  const config = graph.metadata.mermaidConfig?.value.gitGraph;
  const mainName =
    record(config) && config.mainBranchName !== undefined
      ? branchToken(config.mainBranchName)
      : "main";
  const main = branches.find((branch) => branch.name === mainName);
  if (
    !main ||
    main.order !== (record(config) ? (config.mainBranchOrder ?? 0) : 0)
  )
    fail("Main branch order differs from its configuration.");
  const direction = root.layout.direction ?? "LR";
  if (!["LR", "TB", "BT"].includes(String(direction)))
    fail("Unsupported GitGraph direction.");
  const lines = [direction === "LR" ? "gitGraph" : `gitGraph ${direction}:`];
  identity?.component(root.id, { kind: "gitgraph-diagram" }, 1);
  const trace = (object: Row, locator: GitgraphIdentityLocator, line: number) =>
    identity?.object(root.id, text(object.id), locator, line);
  trace(main, { kind: "gitgraph-branch", index: branches.indexOf(main) }, 1);
  for (const option of ofType("options"))
    trace(option, { kind: "gitgraph-options" }, 1);
  const declared = new Set([text(main.id)]),
    heads = new Map<string, string | null>([[text(main.id), null]]);
  let current = text(main.id);
  const commitById = new Map(
    commits.map((commit) => [text(commit.id), commit]),
  );
  // Legacy rows lack the relative positions of author checkouts and forks.
  // Reject instead of synthesizing chronology or appending author events twice.
  const events = objects
    .filter(
      (object) =>
        object.type === "commit" ||
        object.type === "checkout" ||
        (object.type === "branch" && object !== main),
    )
    .sort((a, b) => Number(a.commandOrder) - Number(b.commandOrder));
  if (
    main.commandOrder !== undefined ||
    objects.some(
      (object) => !events.includes(object) && object.commandOrder !== undefined,
    ) ||
    events.some((event, index) => event.commandOrder !== index)
  )
    fail(
      "Missing/invalid commandOrder: legacy chronology requires explicit reimport; ordinals must be complete, unique and contiguous.",
    );
  const usedMerges = new Set<string>(),
    usedLabels = new Set<string>(),
    usedTags = new Set<string>(),
    usedHighlights = new Set<string>();
  let commitIndex = 0,
    checkoutOccurrence = 0;
  for (const event of events) {
    if (event.type === "branch") {
      const id = text(event.id),
        index = branches.indexOf(event);
      if (declared.has(id)) fail("Branch declared twice.");
      lines.push(`    branch ${names.get(id)!} order: ${index}`);
      declared.add(id);
      heads.set(id, heads.get(current) ?? null);
      current = id;
      trace(event, { kind: "gitgraph-branch", index }, lines.length);
      continue;
    }
    if (event.type === "checkout") {
      const id = text(event.branchId),
        branchIndex = branches.findIndex((branch) => branch.id === id);
      if (!declared.has(id) || branchIndex < 0)
        fail("Checkout precedes its branch declaration.");
      lines.push("    checkout " + names.get(id)!);
      current = id;
      trace(
        event,
        {
          kind: "gitgraph-checkout",
          branchIndex,
          occurrence: checkoutOccurrence++,
          commandOrder: Number(event.commandOrder),
        },
        lines.length,
      );
      continue;
    }
    const commit = event,
      index = commitIndex++;
    if (commits[index] !== commit)
      fail("Command chronology changes commit sequence.");
    const id = text(commit.id),
      branch = text(commit.branch),
      parents = list(commit.parentIds),
      tags = list(commit.tags);
    if (!declared.has(branch) || !names.has(branch))
      fail("Commit branch fork was not causally declared.");
    if (current !== branch)
      fail("Commit branch differs from current authored command state.");
    if (
      (heads.get(branch) ?? null) !== (parents[0] ?? null) ||
      parents.some(
        (parent) =>
          !commitById.has(parent) ||
          Number(commitById.get(parent)!.order) >= index,
      ) ||
      new Set(parents).size !== parents.length
    )
      fail("Commit parent topology differs from exact native branch heads.");
    const kind = commit.commitType;
    let command: string;
    if (kind === "merge") {
      const matching = merges.filter((merge) => merge.commitId === id);
      if (matching.length !== 1 || parents.length !== 2)
        fail("Merge membership/topology is incomplete.");
      const merge = matching[0]!,
        source = text(merge.sourceBranch);
      if (
        merge.targetBranch !== branch ||
        source === branch ||
        !declared.has(source) ||
        heads.get(source) !== parents[1] ||
        commitById.get(parents[1]!)?.branch !== source
      )
        fail("Merge source/target branch heads differ.");
      if (
        commit.message !== undefined &&
        commit.message !==
          `merged branch ${names.get(source)!} into ${names.get(branch)!}`
      )
        fail("Merge generated message differs from semantic data.");
      if (typeof commit.customId !== "boolean")
        fail("Missing merge custom-ID semantics.");
      command =
        "    merge " +
        names.get(source)! +
        (commit.customId ? " id: " + quoted(commit.commitId) : "");
      if (commit.customType !== undefined) {
        if (
          !["normal", "reverse", "highlight"].includes(
            String(commit.customType),
          )
        )
          fail("Unsupported merge symbol override.");
        command += " type: " + String(commit.customType).toUpperCase();
      }
      usedMerges.add(text(merge.id));
    } else if (kind === "cherry-pick") {
      const sourceCommit = commitById.get(parents[1] ?? "");
      if (
        parents.length !== 2 ||
        !sourceCommit ||
        sourceCommit.customId !== true ||
        sourceCommit.branch === branch ||
        commit.customId !== false ||
        commit.customType !== undefined ||
        !tags.length
      ) {
        fail(
          "Cherry-pick requires an explicit source commit from another branch and retained tags.",
        );
      }
      const expectedMessage =
        "cherry-picked " +
        (sourceCommit.message ?? "") +
        " into " +
        names.get(branch)!;
      if (commit.message !== expectedMessage)
        fail("Cherry-pick generated message differs from semantic data.");
      command = "    cherry-pick id: " + quoted(sourceCommit.commitId);
      if (
        commit.cherryPickParentId !== undefined ||
        sourceCommit.commitType === "merge"
      ) {
        const pickedParent = commitById.get(text(commit.cherryPickParentId));
        if (
          !pickedParent ||
          !list(sourceCommit.parentIds).includes(text(pickedParent.id))
        )
          fail("Cherry-pick requires a direct parent of the source commit.");
        command += " parent: " + quoted(pickedParent.commitId);
      }
    } else {
      if (
        !["normal", "reverse", "highlight"].includes(String(kind)) ||
        parents.length > 1 ||
        commit.customId !== true ||
        commit.customType !== undefined
      )
        fail("Unsupported ordinary commit type or ID.");
      command =
        "    commit id: " +
        quoted(commit.commitId) +
        " type: " +
        String(kind).toUpperCase();
      if (commit.message !== undefined)
        command += " msg: " + quoted(commit.message, true);
      if (merges.some((merge) => merge.commitId === id))
        fail("Non-merge has a merge alias.");
    }
    command += tags.map((tag) => " tag: " + quoted(tag)).join("");
    lines.push(command);
    const line = lines.length;
    trace(commit, { kind: "gitgraph-commit", index }, line);
    for (const merge of merges.filter((value) => value.commitId === id))
      trace(merge, { kind: "gitgraph-merge", index }, line);
    const labels = ofType("commit-id").filter(
      (label) => label.value === commit.commitId,
    );
    if (labels.length !== (commit.customId ? 1 : 0))
      fail("Commit-ID alias membership differs.");
    for (const label of labels) {
      if (label.short !== text(commit.commitId).slice(0, 7))
        fail("Commit short ID differs.");
      usedLabels.add(text(label.id));
      trace(label, { kind: "gitgraph-id", index }, line);
    }
    const aliases = ofType("tag").filter((tag) => tag.commitId === id);
    if (JSON.stringify(aliases.map((tag) => tag.name)) !== JSON.stringify(tags))
      fail("Tag aliases differ in membership or order.");
    aliases.forEach((tag, tagIndex) => {
      usedTags.add(text(tag.id));
      trace(tag, { kind: "gitgraph-tag", index, tagIndex }, line);
    });
    const highlights = ofType("highlight").filter((highlight) =>
      list(highlight.commitIds).includes(id),
    );
    if (highlights.length !== (kind === "highlight" ? 1 : 0))
      fail("Highlight membership differs.");
    for (const highlight of highlights) {
      if (list(highlight.commitIds).length !== 1)
        fail("Combined highlight ownership needs another slice.");
      usedHighlights.add(text(highlight.id));
      trace(highlight, { kind: "gitgraph-highlight", index }, line);
    }
    heads.set(branch, id);
  }
  if (
    declared.size !== branches.length ||
    usedMerges.size !== merges.length ||
    usedLabels.size !== ofType("commit-id").length ||
    usedTags.size !== ofType("tag").length ||
    usedHighlights.size !== ofType("highlight").length
  )
    fail("Unrepresented business object remains.");
  return lines;
}
