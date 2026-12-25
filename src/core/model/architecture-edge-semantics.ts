import { type JsonObject } from "../domain/graph-json-v1/types.js";

export type ArchitectureSide = "L" | "R" | "T" | "B";

const opposite: Readonly<Record<ArchitectureSide, ArchitectureSide>> = {
  L: "R",
  R: "L",
  T: "B",
  B: "T",
};

const direction: Readonly<Record<string, ArchitectureSide>> = {
  left: "L",
  right: "R",
  top: "T",
  bottom: "B",
};

/** Independent ports/arrows take precedence. Absent fields retain the exact
 * pre-numeric GraphJSON meaning, so old documents need no migration. */
export function architectureEdgeSemantics(row: JsonObject) {
  const lhsDir = (row.sourceSide ??
    direction[String(row.direction ?? "right")]) as ArchitectureSide;
  const rhsDir = (row.targetSide ?? opposite[lhsDir]) as ArchitectureSide;
  if (
    !Object.hasOwn(opposite, lhsDir) ||
    !Object.hasOwn(opposite, rhsDir) ||
    lhsDir === rhsDir
  )
    throw Error("ARCHITECTURE_NATIVE_RELATION_PORT_INVALID");
  return {
    lhsDir,
    rhsDir,
    lhsInto: row.sourceArrow === undefined ? false : row.sourceArrow === true,
    rhsInto:
      row.targetArrow === undefined
        ? row.type === "directed-edge"
        : row.targetArrow === true,
    lhsGroup: row.sourceGroup === true,
    rhsGroup: row.targetGroup === true,
    ...(typeof row.label === "string" && row.label ? { title: row.label } : {}),
  };
}
