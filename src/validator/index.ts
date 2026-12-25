import {
  createComponentDefinitionRegistry,
  registerProductionFamilyDefinitions,
  validateGraphJsonV1,
  type ValidationOptions,
} from "../core/index.js";
const registry = createComponentDefinitionRegistry();
registerProductionFamilyDefinitions(registry);
export function validateBearGraph(
  input: unknown,
  options: ValidationOptions = {},
) {
  return validateGraphJsonV1(input, { registry, ...options });
}
import { validateSchema } from "../core/domain/graph-json-v1/schema-validator.js";
import { type Graph } from "../spec/index.js";
export interface Issue {
  code: string;
  path: string;
  message: string;
}
export class GraphError extends Error {
  constructor(public issues: Issue[]) {
    super(
      issues.map((i) => i.code + " " + i.path + " " + i.message).join("\n"),
    );
    this.name = "GraphError";
  }
}
export function fail(code: string, path: string, message: string): never {
  throw new GraphError([{ code, path, message }]);
}
export class GraphValidator {
  static validate(input: unknown) {
    input = migrateGraph(input);
    const check = validateSchema;
    const issues: Issue[] = [];
    if (!check(input)) {
      for (const e of check.errors ?? [])
        issues.push({
          code: "SCHEMA",
          path:
            e.instancePath +
              (e.keyword === "required"
                ? "/" + e.params.missingProperty
                : "") || "/",
          message: e.message ?? "Invalid field",
        });
      return { valid: false, issues };
    }
    const g = input as Graph;
    function issue(code: string, path: string, id: string) {
      issues.push({
        code,
        path,
        message: code.replaceAll("_", " ").toLowerCase() + ' "' + id + '"',
      });
    }
    function index<T extends { id: string }>(list: T[], path: string) {
      const map = new Map<string, T>();
      list.forEach((item, i) => {
        if (map.has(item.id))
          issue("DUPLICATE_ID", path + "/" + i + "/id", item.id);
        map.set(item.id, item);
      });
      return map;
    }
    const nodes = index(g.components, "/components"),
      assets = index(g.assets, "/assets");
    index(g.connections, "/connections");
    const ports = new Map<string, Set<string>>();
    const objects = new Map<string, Set<string>>();
    const resolved = new Set<string>();
    g.components.forEach((n, i) => {
      const p = "/components/" + i;
      if (!Object.hasOwn(g.libraries, n.libraryRef))
        issue("UNKNOWN_LIBRARY", p + "/libraryRef", n.libraryRef);
      if (n.assetRef && !assets.has(n.assetRef))
        issue("UNKNOWN_ASSET", p + "/assetRef", n.assetRef);
      ports.set(n.id, new Set(index(n.ports, p + "/ports").keys()));
      const ids = new Set<string>();
      if (Array.isArray(n.data.objects))
        n.data.objects.forEach((o, j) => {
          if (typeof o?.id === "string") {
            if (ids.has(o.id))
              issue("DUPLICATE_ID", p + "/data/objects/" + j + "/id", o.id);
            ids.add(o.id);
          }
        });
      objects.set(n.id, ids);
      n.ports.forEach(({ bind }, j) => {
        if (bind.scope === "object" && !ids.has(bind.objectId))
          issue(
            "UNKNOWN_OBJECT",
            p + "/ports/" + j + "/bind/objectId",
            bind.objectId,
          );
      });
      const parent = n.placement.parentId;
      if (parent && !nodes.has(parent))
        issue("UNKNOWN_PARENT", p + "/placement/parentId", parent);
      const seen = new Set<string>();
      let cur: string | null = n.id;
      while (cur && !resolved.has(cur)) {
        if (seen.has(cur)) {
          issue("PARENT_CYCLE", p + "/placement/parentId", cur);
          break;
        }
        seen.add(cur);
        cur = nodes.get(cur)?.placement.parentId ?? null;
      }
      for (const id of seen) resolved.add(id);
    });
    g.connections.forEach((e, i) => {
      const p = "/connections/" + i;
      if (!Object.hasOwn(g.libraries, e.libraryRef))
        issue("UNKNOWN_LIBRARY", p + "/libraryRef", e.libraryRef);
      if (e.ownerId && !nodes.has(e.ownerId))
        issue("UNKNOWN_OWNER", p + "/ownerId", e.ownerId);
      for (const side of ["source", "target"] as const) {
        const { componentId, portId, objectId } = e[side],
          q = p + "/" + side;
        if (!nodes.has(componentId))
          issue("UNKNOWN_COMPONENT", q + "/componentId", componentId);
        else if (!ports.get(componentId)?.has(portId))
          issue("UNKNOWN_PORT", q + "/portId", portId);
        if (objectId && !objects.get(componentId)?.has(objectId))
          issue("UNKNOWN_OBJECT", q + "/objectId", objectId);
      }
    });
    if (!issues.length && g.components.some((n) => n.libraryRef === "core")) {
      for (const error of validateBearGraph(g).issues)
        issues.push({
          code: error.code,
          path: error.jsonPointer,
          message: error.message,
        });
    }
    return { valid: issues.length === 0, issues };
  }
  static read(input: unknown): Graph {
    const result = this.validate(input);
    if (!result.valid) throw new GraphError(result.issues);
    return migrateGraph(input) as Graph;
  }
}

function migrateGraph(input: unknown) {
  if (
    input &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    "format" in input &&
    input.format === "graphjson" &&
    "schemaVersion" in input &&
    input.schemaVersion === 1
  )
    return { ...input, format: "beargraph" };
  return input;
}
