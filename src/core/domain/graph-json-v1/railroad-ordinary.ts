import { type JsonObject } from "./types.js";
import { hashText } from "../../shared/hash.js";

export const RAILROAD_ORDINARY_UNBOUNDED = 2147483647;

export type RailroadOrdinaryAst =
  | { readonly type: "terminal"; readonly value: string }
  | { readonly type: "nonterminal"; readonly name: string }
  | {
      readonly type: "sequence";
      readonly elements: readonly RailroadOrdinaryAst[];
    }
  | {
      readonly type: "choice";
      readonly alternatives: readonly RailroadOrdinaryAst[];
    }
  | { readonly type: "optional"; readonly element: RailroadOrdinaryAst }
  | {
      readonly type: "repetition";
      readonly element: RailroadOrdinaryAst;
      readonly min: 0 | 1;
    };

export type RailroadOrdinaryObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface RailroadOrdinaryRule {
  readonly id: string;
  readonly name: string;
  readonly expression: string;
}

export interface RailroadOrdinarySlot {
  readonly ruleId: string;
  readonly path: readonly number[];
  readonly type: RailroadOrdinaryAst["type"];
  readonly objectId: string;
  readonly ast: RailroadOrdinaryAst;
}

const fail = (reason: string): never => {
  throw new TypeError(`RAILROAD_ORDINARY_${reason}`);
};

const text = (value: unknown): string =>
  typeof value === "string" &&
  !!value.trim() &&
  value === value.trim() &&
  !/[\r\n\u0000-\u001f]/.test(value)
    ? value
    : fail("TEXT_INVALID");

export function railroadOrdinaryName(value: unknown): string {
  const name = text(value);
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) return fail("NAME_INVALID");
  return name;
}

/** Syntax/projection only. This parser never computes geometry or executes
 * Mermaid; the observed official DB must independently match this AST. */
export function parseRailroadOrdinaryExpression(
  source: string,
): RailroadOrdinaryAst {
  text(source);
  if (source.length > 100_000) return fail("EXPRESSION_TOO_LARGE");
  let at = 0,
    depth = 0,
    nodes = 0;
  const ws = () => {
    while (/\s/.test(source[at] ?? "") && at < source.length) at++;
  };
  const node = <T extends RailroadOrdinaryAst>(value: T): T => {
    if (++nodes > 10_000) fail("NODE_LIMIT");
    return value;
  };
  const expression = (): RailroadOrdinaryAst => {
    if (++depth > 64) return fail("DEPTH_LIMIT");
    const alternatives = [sequence()];
    ws();
    while (source[at] === "|") {
      at++;
      alternatives.push(sequence());
      ws();
    }
    depth--;
    return alternatives.length === 1
      ? alternatives[0]!
      : node({ type: "choice", alternatives });
  };
  const sequence = (): RailroadOrdinaryAst => {
    const elements: RailroadOrdinaryAst[] = [];
    ws();
    while (at < source.length && ![")", "|"].includes(source[at]!)) {
      elements.push(atom());
      ws();
    }
    if (!elements.length) return fail("EMPTY_BRANCH");
    return elements.length === 1
      ? elements[0]!
      : node({ type: "sequence", elements });
  };
  const atom = (): RailroadOrdinaryAst => {
    ws();
    let value: RailroadOrdinaryAst;
    if (source[at] === "(") {
      at++;
      value = expression();
      ws();
      if (source[at++] !== ")") return fail("PARENTHESIS_INVALID");
    } else if (source[at] === '"') {
      const begin = at++;
      while (at < source.length && source[at] !== '"') {
        if (source[at] === "\\")
          return fail("ESCAPED_TERMINAL_OUTSIDE_ORDINARY_SCOPE");
        at++;
      }
      if (source[at++] !== '"') return fail("TERMINAL_INVALID");
      value = node({
        type: "terminal",
        value: text(source.slice(begin + 1, at - 1)),
      });
    } else {
      const match = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(source.slice(at));
      if (!match) return fail("TOKEN_INVALID");
      at += match[0].length;
      value = node({ type: "nonterminal", name: match[0] });
    }
    ws();
    const suffix = source[at];
    if (suffix === "?" || suffix === "*" || suffix === "+") {
      at++;
      value =
        suffix === "?"
          ? node({ type: "optional", element: value })
          : node({
              type: "repetition",
              element: value,
              min: suffix === "*" ? 0 : 1,
            });
      ws();
      if (["?", "*", "+"].includes(source[at] ?? ""))
        return fail("STACKED_POSTFIX_OUTSIDE_ORDINARY_SCOPE");
    }
    return value;
  };
  const result = expression();
  ws();
  if (at !== source.length) return fail("TRAILING_TOKEN");
  return result;
}

export function renderRailroadOrdinaryExpression(
  ast: RailroadOrdinaryAst,
): string {
  if (ast.type === "terminal") return JSON.stringify(text(ast.value));
  if (ast.type === "nonterminal") return railroadOrdinaryName(ast.name);
  if (ast.type === "sequence")
    return `( ${ast.elements.map(renderRailroadOrdinaryExpression).join(" ")} )`;
  if (ast.type === "choice")
    return `( ${ast.alternatives.map(renderRailroadOrdinaryExpression).join(" | ")} )`;
  return `${renderRailroadOrdinaryExpression(ast.element)}${ast.type === "optional" ? "?" : ast.min === 0 ? "*" : "+"}`;
}

/** Rule expression is authoritative; all secondary rows are complete,
 * validated projections. Scoped IDs are preserved by rule/type traversal
 * ordinal; global terminal/nonterminal IDs are preserved by exact value. */
export function projectRailroadOrdinaryObjects(
  rules: readonly RailroadOrdinaryRule[],
  prior: readonly RailroadOrdinaryObject[] = [],
): {
  readonly objects: readonly RailroadOrdinaryObject[];
  readonly slots: readonly RailroadOrdinarySlot[];
} {
  if (!rules.length) return fail("RULE_REQUIRED");
  const names = new Set<string>(),
    ids = new Set<string>(),
    used = new Set<string>();
  const objects: RailroadOrdinaryObject[] = [],
    slots: RailroadOrdinarySlot[] = [],
    global = new Map<string, string>();
  const idFor = (
    type: string,
    ruleId: string,
    path: readonly number[],
    ordinal: number,
    key?: string,
  ): string => {
    const previous =
      key === undefined
        ? prior.filter((row) => row.type === type && row.ruleId === ruleId)[
            ordinal
          ]
        : prior.find(
            (row) =>
              row.type === type &&
              (type === "terminal" ? row.value : row.name) === key,
          );
    let id =
      previous?.id ??
      `railroad-${type}-${hashText(JSON.stringify(key === undefined ? [ruleId, path] : [key]))}`;
    // Inserting a nested group can put an existing group at its old generated path.
    if (!previous && used.has(id)) {
      const base = id;
      let suffix = 1;
      while (used.has(id) || prior.some((row) => row.id === id))
        id = `${base}-${suffix++}`;
    }
    if (used.has(id) || rules.some((rule) => rule.id === id))
      return fail("OBJECT_ID_COLLISION");
    used.add(id);
    return id;
  };
  for (const rule of rules) {
    railroadOrdinaryName(rule.name);
    text(rule.id);
    if (names.has(rule.name) || ids.has(rule.id)) return fail("RULE_DUPLICATE");
    names.add(rule.name);
    ids.add(rule.id);
    const ast = parseRailroadOrdinaryExpression(rule.expression),
      ordinals = new Map<string, number>();
    const visit = (
      value: RailroadOrdinaryAst,
      path: readonly number[],
    ): void => {
      let objectId = rule.id;
      if (value.type === "terminal" || value.type === "nonterminal") {
        const type = value.type === "terminal" ? "terminal" : "non-terminal",
          key = value.type === "terminal" ? value.value : value.name,
          globalKey = JSON.stringify([type, key]);
        objectId = global.get(globalKey) ?? "";
        if (!objectId) {
          objectId = idFor(type, rule.id, path, 0, key);
          global.set(globalKey, objectId);
          objects.push({
            id: objectId,
            type,
            ...(type === "terminal" ? { value: key } : { name: key }),
          });
        }
      } else {
        const children =
          value.type === "sequence"
            ? value.elements
            : value.type === "choice"
              ? value.alternatives
              : [value.element];
        children.forEach((child, index) => visit(child, [...path, index]));
        const type =
          value.type === "choice"
            ? "choice"
            : value.type === "repetition"
              ? "repetition"
              : value.type === "sequence" && path.length
                ? "grouping"
                : undefined;
        if (type) {
          const ordinal = ordinals.get(type) ?? 0;
          ordinals.set(type, ordinal + 1);
          objectId = idFor(type, rule.id, path, ordinal);
          const fields: JsonObject =
            value.type === "choice"
              ? {
                  alternatives: value.alternatives.map(
                    renderRailroadOrdinaryExpression,
                  ),
                }
              : value.type === "repetition"
                ? { minimum: value.min, maximum: RAILROAD_ORDINARY_UNBOUNDED }
                : { label: renderRailroadOrdinaryExpression(value) };
          objects.push({ id: objectId, type, ruleId: rule.id, ...fields });
        }
      }
      slots.push({
        ruleId: rule.id,
        path: [...path],
        type: value.type,
        objectId,
        ast: value,
      });
    };
    visit(ast, []);
    objects.push({
      id: rule.id,
      type: "grammar-rule",
      name: rule.name,
      expression: renderRailroadOrdinaryExpression(ast),
    });
  }
  return { objects, slots };
}

export function readRailroadOrdinaryObjects(
  input: unknown,
): ReturnType<typeof projectRailroadOrdinaryObjects> {
  if (!Array.isArray(input)) return fail("OBJECTS_INVALID");
  const objects = input as RailroadOrdinaryObject[],
    ids = new Set<string>();
  for (const row of objects) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row) ||
      typeof row.id !== "string" ||
      ids.has(row.id)
    )
      return fail("OBJECTS_INVALID");
    ids.add(row.id);
  }
  const rules = objects
    .filter((row) => row.type === "grammar-rule")
    .map((row) => ({
      id: row.id,
      name: text(row.name),
      expression: text(row.expression),
    }));
  const projected = projectRailroadOrdinaryObjects(rules, objects);
  const keyed = (values: readonly RailroadOrdinaryObject[]) =>
    values
      .map((row) =>
        Object.fromEntries(
          Object.entries(row)
            .filter(
              ([key]) => !(row.type === "grammar-rule" && key === "expression"),
            )
            .sort(([a], [b]) => a.localeCompare(b)),
        ),
      )
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (
    JSON.stringify(keyed(objects)) !== JSON.stringify(keyed(projected.objects))
  )
    return fail("SUMMARY_EXPRESSION_MISMATCH");
  return projected;
}
