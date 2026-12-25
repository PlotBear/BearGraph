import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { type MermaidIdentityLocator } from "./emission-identity.js";
import { assertArchitectureOrdinaryContract } from "../model/architecture-native-contract.js";
import { architectureEdgeSemantics } from "../model/architecture-edge-semantics.js";

const text = (value: unknown) => (typeof value === "string" ? value : "");

export interface ArchitectureEmissionStatement {
  readonly text: string;
  readonly objectId?: string;
  readonly locator?: MermaidIdentityLocator;
}

/** Shared sole-emitter helper. The caller adds its existing config frontmatter
 * and registers each returned statement at the moment its line is appended. */
export function architectureEmissionStatements(
  graph: GraphJsonV1,
  options: { syntax?: "latest" | "universal" } = {},
): readonly ArchitectureEmissionStatement[] {
  const rows = assertArchitectureOrdinaryContract(graph),
    statements: ArchitectureEmissionStatement[] = [
      { text: "architecture-beta", locator: { kind: "diagram" } },
    ],
    aliases = new Map<string, string>();
  rows
    .filter((row) => row.type === "group")
    .forEach((row, index) => aliases.set(String(row.id), `g${index + 1}`));
  rows
    .filter((row) => ["service", "database-service"].includes(String(row.type)))
    .forEach((row, index) => aliases.set(String(row.id), `s${index + 1}`));
  rows
    .filter((row) => row.type === "junction")
    .forEach((row, index) => aliases.set(String(row.id), `j${index + 1}`));
  const label = (value: unknown, alias: string) => {
    const raw = text(value);
    if (!raw) return "";
    if (options.syntax !== "latest" && /[^\u0000-\u007f]/.test(raw)) {
      statements.push({ text: "    %% " + raw });
      return "[" + alias + "]";
    }
    return "[" + raw + "]";
  };
  const emitNode = (
    row: JsonObject,
    collection: "groups" | "services" | "junctions",
  ) => {
    const alias = aliases.get(String(row.id))!,
      icon =
        row.type === "database-service"
          ? "database"
          : (row.icon ?? row.serviceKind),
      iconBody =
        typeof row.iconText === "string"
          ? JSON.stringify(row.iconText)
          : icon
            ? `(${icon})`
            : "",
      owner =
        row.groupId === undefined
          ? ""
          : " in " + aliases.get(String(row.groupId));
    statements.push({
      text: `    ${collection === "groups" ? "group" : collection === "services" ? "service" : "junction"} ${alias}${collection === "junctions" ? "" : iconBody + label(row.label, alias)}${owner}`,
      objectId: String(row.id),
      locator: { kind: "architecture-object", id: alias, collection },
    });
  };
  const emitted = new Set<string>(),
    groups = rows.filter((row) => row.type === "group");
  while (emitted.size < groups.length)
    for (const row of groups)
      if (
        !emitted.has(String(row.id)) &&
        (row.groupId === undefined || emitted.has(String(row.groupId)))
      ) {
        emitNode(row, "groups");
        emitted.add(String(row.id));
      }
  rows
    .filter((row) => ["service", "database-service"].includes(String(row.type)))
    .forEach((row) => emitNode(row, "services"));
  rows
    .filter((row) => row.type === "junction")
    .forEach((row) => emitNode(row, "junctions"));
  rows
    .filter((row) => ["edge", "directed-edge"].includes(String(row.type)))
    .forEach((row, index) => {
      const edge = architectureEdgeSemantics(row),
        sourceId = aliases.get(String(row.sourceId))!,
        targetId = aliases.get(String(row.targetId))!,
        body = edge.title
          ? "-" + label(edge.title, "edge" + index) + "-"
          : "--";
      statements.push({
        text: `    ${sourceId}${edge.lhsGroup ? "{group}" : ""}:${edge.lhsDir} ${edge.lhsInto ? "<" : ""}${body}${edge.rhsInto ? ">" : ""} ${edge.rhsDir}:${targetId}${edge.rhsGroup ? "{group}" : ""}`,
        objectId: String(row.id),
        locator: { kind: "architecture-relation", index, sourceId, targetId },
      });
    });
  rows
    .filter((row) => row.type === "alignment")
    .slice()
    .sort((a, b) => Number(a.order) - Number(b.order))
    .forEach((row, index) =>
      statements.push({
        text: `    align ${row.direction} ${(row.memberIds as string[]).map((id) => aliases.get(id)).join(" ")}`,
        objectId: String(row.id),
        locator: { kind: "architecture-alignment", index },
      }),
    );
  return statements;
}
