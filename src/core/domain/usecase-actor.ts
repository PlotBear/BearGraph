/** Effective actor variants produced by Mermaid 12.2.0's usecase database.
 * `icon` is derived from icon metadata; it is not a legal source `type` value.
 */
export const USECASE_ACTOR_TYPES = Object.freeze([
  "normal",
  "hollow",
  "awesome",
  "icon",
] as const);

export type UsecaseActorType = (typeof USECASE_ACTOR_TYPES)[number];

/** Semantic literal-character escapes in a Markdown label, not renderer state.
 * Offsets are UTF-16 positions in the decoded `label`; code retains the numeric
 * entity value (including leading zeroes used by official SVG text mode).
 * JSON text matches the existing closed family-field string contract.
 */
export interface UsecaseActorLabelEntity {
  readonly offset: number;
  readonly code: string;
}

export function usecaseActorLabelEntities(
  data: Readonly<Record<string, unknown>>,
): readonly UsecaseActorLabelEntity[] {
  if (!Object.hasOwn(data, "labelEntities")) return [];
  const invalid = () => {
    throw new Error("USECASE_ACTOR_LABEL_ENTITIES_INVALID");
  };
  if (
    typeof data.labelEntities !== "string" ||
    data.labelType !== "markdown" ||
    typeof data.label !== "string"
  )
    return invalid();
  let rows: unknown;
  try {
    rows = JSON.parse(data.labelEntities);
  } catch {
    return invalid();
  }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 10_000)
    return invalid();
  let end = 0;
  for (const row of rows) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row) ||
      Object.keys(row).length !== 2 ||
      !Object.hasOwn(row, "offset") ||
      !Object.hasOwn(row, "code")
    )
      return invalid();
    const { offset, code } = row as Record<string, unknown>;
    if (
      typeof offset !== "number" ||
      !Number.isInteger(offset) ||
      offset < end ||
      typeof code !== "string" ||
      !/^\d+$/.test(code)
    )
      return invalid();
    const value = Number(code);
    if (!Number.isInteger(value) || value < 0 || value > 0x10ffff)
      return invalid();
    const character = String.fromCodePoint(value);
    if (data.label.slice(offset, offset + character.length) !== character)
      return invalid();
    end = offset + character.length;
  }
  return rows as UsecaseActorLabelEntity[];
}

export function usecaseActorType(
  data: Readonly<Record<string, unknown>>,
): UsecaseActorType {
  if (typeof data.icon === "string" && data.icon.length > 0) return "icon";
  return data.actorType === "hollow" ||
    data.actorType === "awesome" ||
    data.actorType === "icon"
    ? data.actorType
    : "normal";
}

/** Shared semantic check; callers retain their closed field/type schemas.
 * Never replaces, repairs or deletes author data.
 */
export function validateUsecaseActorMetadata(
  data: Readonly<Record<string, unknown>>,
  issue: (path: string, code: string, message: string) => void,
): void {
  if (
    Object.hasOwn(data, "labelType") &&
    data.labelType !== "text" &&
    data.labelType !== "markdown"
  ) {
    issue(
      "/labelType",
      "USECASE_ACTOR_LABEL_TYPE_INVALID",
      "Actor label type must be text or markdown; omission means text.",
    );
  }
  try {
    usecaseActorLabelEntities(data);
  } catch {
    issue(
      "/labelEntities",
      "USECASE_ACTOR_LABEL_ENTITIES_INVALID",
      "Markdown literal-character entities must be ordered, non-overlapping offsets matching their label code points.",
    );
  }
  const type = data.actorType;
  if (
    Object.hasOwn(data, "actorType") &&
    !USECASE_ACTOR_TYPES.includes(type as UsecaseActorType)
  ) {
    issue(
      "/actorType",
      "USECASE_ACTOR_TYPE_INVALID",
      "Actor type must be normal, hollow, awesome or the derived icon variant.",
    );
  }
  const icon = typeof data.icon === "string" && data.icon.length > 0;
  if (Object.hasOwn(data, "icon") && !icon) {
    issue(
      "/icon",
      "USECASE_ACTOR_ICON_INVALID",
      "An explicit icon must be a non-empty resource name; omit it for a normal actor.",
    );
  }
  if (type === "icon" && !icon) {
    issue(
      "/icon",
      "USECASE_ACTOR_ICON_REQUIRED",
      "The derived icon actor requires an icon resource name.",
    );
  }
  if (icon && type !== undefined && type !== "normal" && type !== "icon") {
    issue(
      "/actorType",
      "USECASE_ACTOR_ICON_TYPE_CONFLICT",
      "Icon metadata cannot be combined with hollow or awesome geometry.",
    );
  }
  if (Object.hasOwn(data, "business") && typeof data.business !== "boolean") {
    issue(
      "/business",
      "USECASE_ACTOR_BUSINESS_INVALID",
      "Business metadata must be a boolean.",
    );
  } else if (
    data.business === true &&
    !["normal", "hollow"].includes(usecaseActorType(data))
  ) {
    issue(
      "/business",
      "USECASE_ACTOR_BUSINESS_TYPE_CONFLICT",
      "Business actors must use normal or hollow geometry.",
    );
  }
  if (
    Object.hasOwn(data, "stereotype") &&
    (typeof data.stereotype !== "string" || data.stereotype.length === 0)
  ) {
    issue(
      "/stereotype",
      "USECASE_ACTOR_STEREOTYPE_INVALID",
      "An explicit stereotype must be non-empty text.",
    );
  }
}
