import { fail } from "../validator/index.js";
import type { Graph } from "../spec/index.js";
export type PropertyChange =
  { path: string; value: unknown } | { path: string; remove: true };
function keys(path: string) {
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    /\x7e(?![01])/.test(path)
  )
    fail("INVALID_POINTER", "/", "Expected a JSON Pointer");
  return path
    .slice(1)
    .split("/")
    .map((k) => k.replaceAll("\x7e1", "/").replaceAll("\x7e0", "\x7e"));
}
function parentOf(root: Graph, path: string) {
  const parts = keys(path),
    key = parts.pop()!;
  let parent: unknown = root;
  for (const part of parts) {
    if (!parent || typeof parent !== "object" || !Object.hasOwn(parent, part))
      fail("UNKNOWN_PROPERTY", path, "Parent does not exist");
    parent = Reflect.get(parent, part);
  }
  if (!parent || typeof parent !== "object")
    fail("UNKNOWN_PROPERTY", path, "Expected object or array parent");
  return { parent, key };
}
export function getProperty(root: Graph, path: string) {
  if (path === "") return structuredClone(root);
  const { parent, key } = parentOf(root, path);
  return Object.hasOwn(parent, key)
    ? structuredClone(Reflect.get(parent, key))
    : undefined;
}
export function setProperty(root: Graph, change: PropertyChange) {
  const { path } = change,
    { parent, key } = parentOf(root, path);
  const remove = "remove" in change;
  if (remove && !Object.hasOwn(parent, key))
    fail("UNKNOWN_PROPERTY", path, "Missing property");
  if (!remove && change.value === undefined)
    fail("INVALID_VALUE", path, "Use unset to remove a property");
  if (Array.isArray(parent)) {
    if (key === "-" && !remove) {
      parent.push(structuredClone(change.value));
      return;
    }
    if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= parent.length)
      fail("INVALID_INDEX", path, "Use an existing index or append with -");
    if (remove) {
      parent.splice(Number(key), 1);
      return;
    }
  }
  if (remove) Reflect.deleteProperty(parent, key);
  else
    Object.defineProperty(parent, key, {
      value: structuredClone(change.value),
      enumerable: true,
      writable: true,
      configurable: true,
    });
}
