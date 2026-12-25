import { type GraphJsonV1, type JsonObject } from "./graph-json-v1/types.js";

export const STRUCTURAL_NATIVE_FAMILIES = [
  "ishikawa",
  "wardley",
  "cynefin",
] as const;

export type StructuralNativeFamily =
  (typeof STRUCTURAL_NATIVE_FAMILIES)[number];

export type StructuralNativeObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface StructuralContentField {
  readonly category: "content" | "structure";
  readonly required: boolean;
}

const required = (
  category: StructuralContentField["category"],
): StructuralContentField => ({ category, required: true });

const optional = (
  category: StructuralContentField["category"],
): StructuralContentField => ({ category, required: false });

const content = required("content"),
  reference = required("structure"),
  optionalContent = optional("content");

/** One reviewed closed field vocabulary, shared by inventory and the sole emitter.
 * Every business coordinate/reference/order is protected, never presentation. */
export const STRUCTURAL_CONTENT_FIELDS: Readonly<
  Record<
    StructuralNativeFamily,
    Readonly<Record<string, Readonly<Record<string, StructuralContentField>>>>
  >
> = {
  ishikawa: {
    problem: { label: content, order: reference },
    "cause-group": { problemId: reference, label: content, order: reference },
    cause: { groupId: reference, label: content, order: reference },
    "nested-cause-group": {
      causeId: reference,
      label: content,
      order: reference,
    },
  },
  wardley: {
    anchor: { label: content, visibility: content, evolution: content },
    component: {
      label: content,
      visibility: content,
      evolution: content,
      inertia: optionalContent,
      sourceStrategy: optionalContent,
      labelOffsetX: optionalContent,
      labelOffsetY: optionalContent,
    },
    "map-size": { width: content, height: content },
    "evolution-axis": { stages: content, boundaries: content },
    "annotations-box": { visibility: content, evolution: content },
    annotation: {
      number: content,
      visibility: content,
      evolution: content,
      text: content,
    },
    accelerator: { name: content, visibility: content, evolution: content },
    deaccelerator: { name: content, visibility: content, evolution: content },
    dependency: {
      sourceId: reference,
      targetId: reference,
      label: optionalContent,
      dashed: optionalContent,
      flow: optionalContent,
    },
    evolution: { componentId: reference, target: content },
    note: { text: content, visibility: content, evolution: content },
    pipeline: { parentId: reference, componentIds: reference },
  },
  cynefin: {
    domain: { name: reference },
    item: { label: content, domainId: reference },
    transition: {
      sourceId: reference,
      targetId: reference,
      label: optionalContent,
    },
  },
};

export function isStructuralNativeFamily(
  value: string,
): value is StructuralNativeFamily {
  return (STRUCTURAL_NATIVE_FAMILIES as readonly string[]).includes(value);
}

const fail = (code: string): never => {
  throw new TypeError("STRUCTURAL_NATIVE_" + code);
};

const coordinate = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 1;

const text = (value: unknown): value is string =>
  typeof value === "string" && !!value.trim() && value === value.trim();

export const CYNEFIN_DOMAIN_NAMES = [
  "complex",
  "complicated",
  "clear",
  "chaotic",
  "confusion",
] as const;

/** Pure current-content check. It never mutates IDs, values or collection order.
 * Unsupported source facts fail before any source statement can be omitted. */
export function assertStructuralNativeContent(
  graph: GraphJsonV1,
  expected?: StructuralNativeFamily,
): readonly StructuralNativeObject[] {
  const family = graph.metadata.diagramType,
    root = graph.components[0];
  if (
    !isStructuralNativeFamily(family) ||
    (expected !== undefined && family !== expected) ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid." + family ||
    root.semanticFamily !== family ||
    root.semanticKind !== family ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    return fail("STRUCTURE_INVALID");
  const objects = root.data.objects as readonly StructuralNativeObject[],
    byId = new Map<string, StructuralNativeObject>();
  for (const object of objects) {
    if (
      !object ||
      typeof object !== "object" ||
      Array.isArray(object) ||
      typeof object.id !== "string" ||
      !object.id ||
      byId.has(object.id) ||
      typeof object.type !== "string"
    )
      return fail("OBJECT_ID_INVALID");
    byId.set(object.id, object);
    const fields = STRUCTURAL_CONTENT_FIELDS[family][object.type];
    if (
      !fields ||
      Object.keys(object).some(
        (key) => !["id", "type"].includes(key) && !(key in fields),
      )
    )
      return fail("OBJECT_FIELD_UNREPRESENTABLE");
    if (
      Object.entries(fields).some(
        ([key, spec]) => spec.required && !Object.hasOwn(object, key),
      )
    )
      return fail("REQUIRED_VALUE_MISSING");
    for (const key of ["label", "text"])
      if (Object.hasOwn(object, key) && !text(object[key]))
        return fail("TEXT_INVALID");
  }
  const referenceTo = (
    value: unknown,
    types: readonly string[],
  ): StructuralNativeObject => {
    const target = typeof value === "string" ? byId.get(value) : undefined;
    if (!target || !types.includes(target.type))
      return fail("REFERENCE_INVALID");
    return target;
  };
  if (family === "ishikawa") {
    if (graph.metadata.title !== undefined)
      return fail("ISHIKAWA_TITLE_UNREPRESENTABLE");
    const problems = objects.filter((object) => object.type === "problem"),
      visited = new Set<string>(),
      active = new Set<string>();
    if (problems.length !== 1 || problems[0]!.order !== 0)
      return fail("ISHIKAWA_PROBLEM_INVALID");
    const parentKey: Readonly<Record<string, string>> = {
      "cause-group": "problemId",
      cause: "groupId",
      "nested-cause-group": "causeId",
    };
    for (const object of objects) {
      if (!Number.isSafeInteger(object.order) || (object.order as number) < 0)
        return fail("ISHIKAWA_ORDER_INVALID");
      if (object.type === "cause-group")
        referenceTo(object.problemId, ["problem"]);
      if (object.type === "cause")
        referenceTo(object.groupId, ["cause-group", "nested-cause-group"]);
      if (object.type === "nested-cause-group")
        referenceTo(object.causeId, ["cause"]);
    }
    const visit = (object: StructuralNativeObject): void => {
      if (active.has(object.id) || visited.has(object.id))
        return fail("ISHIKAWA_CYCLE_INVALID");
      active.add(object.id);
      visited.add(object.id);
      const children = objects.filter(
        (child) =>
          parentKey[child.type] && child[parentKey[child.type]!] === object.id,
      );
      if (
        new Set(children.map((child) => child.order)).size !== children.length
      )
        return fail("ISHIKAWA_ORDER_AMBIGUOUS");
      for (const child of children) visit(child);
      active.delete(object.id);
    };
    visit(problems[0]!);
    if (visited.size !== objects.length)
      return fail("ISHIKAWA_HIERARCHY_INCOMPLETE");
  } else if (family === "wardley") {
    const names = new Set<string>(),
      parents = new Set<string>(),
      members = new Map<string, string>(),
      trends = new Set<string>();
    for (const type of ["map-size", "evolution-axis", "annotations-box"])
      if (objects.filter((object) => object.type === type).length > 1)
        return fail("WARDLEY_SINGLETON_INVALID");
    for (const pipeline of objects.filter(
      (object) => object.type === "pipeline",
    )) {
      const parent = referenceTo(pipeline.parentId, ["anchor", "component"]),
        ids = pipeline.componentIds;
      if (
        parents.has(parent.id) ||
        !Array.isArray(ids) ||
        !ids.length ||
        ids.some((id) => typeof id !== "string") ||
        new Set(ids).size !== ids.length
      )
        return fail("WARDLEY_PIPELINE_INVALID");
      parents.add(parent.id);
      for (const id of ids as readonly string[]) {
        const member = referenceTo(id, ["component"]);
        if (
          member.id === parent.id ||
          members.has(id) ||
          member.visibility !== parent.visibility ||
          member.inertia === true ||
          member.sourceStrategy !== undefined
        )
          return fail("WARDLEY_PIPELINE_UNREPRESENTABLE");
        members.set(id, parent.id);
      }
    }
    if ([...parents].some((id) => members.has(id)))
      return fail("WARDLEY_PIPELINE_NESTING_UNREPRESENTABLE");
    for (const object of objects) {
      if (
        [
          "anchor",
          "component",
          "note",
          "annotations-box",
          "annotation",
          "accelerator",
          "deaccelerator",
        ].includes(object.type) &&
        (!coordinate(object.visibility) || !coordinate(object.evolution))
      )
        return fail("WARDLEY_COORDINATE_INVALID");
      if (object.type === "anchor" || object.type === "component") {
        const parent = members.get(object.id),
          name = parent
            ? String(byId.get(parent)!.label) + "_" + String(object.label)
            : String(object.label);
        if (names.has(name)) return fail("WARDLEY_OFFICIAL_ID_COLLISION");
        names.add(name);
      }
      if (
        (object.inertia !== undefined && typeof object.inertia !== "boolean") ||
        (object.sourceStrategy !== undefined &&
          !["build", "buy", "outsource", "market"].includes(
            String(object.sourceStrategy),
          ))
      )
        return fail("WARDLEY_DECORATOR_INVALID");
      if (
        object.type === "component" &&
        ((object.labelOffsetX === undefined) !==
          (object.labelOffsetY === undefined) ||
          ["labelOffsetX", "labelOffsetY"].some(
            (key) =>
              object[key] !== undefined &&
              (typeof object[key] !== "number" ||
                !Number.isSafeInteger(object[key])),
          ))
      )
        return fail("WARDLEY_LABEL_OFFSET_INVALID");
      if (
        object.type === "map-size" &&
        ["width", "height"].some(
          (key) =>
            typeof object[key] !== "number" ||
            !Number.isSafeInteger(object[key]) ||
            Number(object[key]) <= 0,
        )
      )
        return fail("WARDLEY_SIZE_INVALID");
      if (object.type === "evolution-axis") {
        if (
          !Array.isArray(object.stages) ||
          object.stages.length < 2 ||
          object.stages.some((stage) => !text(stage)) ||
          !Array.isArray(object.boundaries) ||
          ![0, object.stages.length].includes(object.boundaries.length) ||
          object.boundaries.some((boundary) => !coordinate(boundary))
        )
          return fail("WARDLEY_AXIS_INVALID");
      }
      if (
        object.type === "annotation" &&
        (!Number.isSafeInteger(object.number) || Number(object.number) < 0)
      )
        return fail("WARDLEY_ANNOTATION_INVALID");
      if (
        ["accelerator", "deaccelerator"].includes(object.type) &&
        !text(object.name)
      )
        return fail("WARDLEY_ACCELERATOR_INVALID");
      if (object.type === "dependency") {
        const from = referenceTo(object.sourceId, ["anchor", "component"]),
          to = referenceTo(object.targetId, ["anchor", "component"]);
        if (
          from === to ||
          (object.dashed !== undefined && typeof object.dashed !== "boolean") ||
          (object.flow !== undefined &&
            !["forward", "backward", "bidirectional"].includes(
              String(object.flow),
            ))
        )
          return fail("WARDLEY_DEPENDENCY_INVALID");
        if (object.label !== undefined && /[\r\n%;]/.test(String(object.label)))
          return fail("WARDLEY_DEPENDENCY_LABEL_UNREPRESENTABLE");
      }
      if (object.type === "evolution") {
        const component = referenceTo(object.componentId, ["component"]);
        if (!coordinate(object.target) || trends.has(component.id))
          return fail("WARDLEY_EVOLUTION_UNREPRESENTABLE");
        trends.add(component.id);
      }
    }
  } else {
    const domains = objects.filter((object) => object.type === "domain"),
      names = new Set(domains.map((object) => object.name));
    if (
      domains.length !== 5 ||
      names.size !== 5 ||
      CYNEFIN_DOMAIN_NAMES.some((name) => !names.has(name))
    )
      return fail("CYNEFIN_DOMAINS_INVALID");
    for (const object of objects) {
      if (object.type === "item") referenceTo(object.domainId, ["domain"]);
      if (object.type === "transition") {
        const from = referenceTo(object.sourceId, ["domain"]),
          to = referenceTo(object.targetId, ["domain"]);
        if (from === to) return fail("CYNEFIN_TRANSITION_INVALID");
      }
    }
    // Confusion overflow is legal canonical/source content. A presentation must
    // retain hidden item identities and represent the visible +N aggregate.
    // Observed renderers lacking that ownership contract reject at their boundary.
  }
  return objects;
}
