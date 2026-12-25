/** Mermaid requirementDiagram's six public requirement declarations (12.2.0). */
export const REQUIREMENT_TYPE_BY_KIND = Object.freeze({
  requirement: "requirement",
  "functional-requirement": "functionalRequirement",
  "performance-requirement": "performanceRequirement",
  "interface-requirement": "interfaceRequirement",
  "physical-requirement": "physicalRequirement",
  "design-constraint": "designConstraint",
} as const);

export type RequirementSemanticKind = keyof typeof REQUIREMENT_TYPE_BY_KIND;

export function isRequirementSemanticKind(
  kind: string,
): kind is RequirementSemanticKind {
  return Object.hasOwn(REQUIREMENT_TYPE_BY_KIND, kind);
}

export function requirementTypeForKind(kind: string): string | undefined {
  return isRequirementSemanticKind(kind)
    ? REQUIREMENT_TYPE_BY_KIND[kind]
    : undefined;
}

/** Pinned RequirementDB business enums, independent of editor appearance. */
export const REQUIREMENT_RELATION_TYPES = Object.freeze([
  "contains",
  "copies",
  "derives",
  "satisfies",
  "verifies",
  "refines",
  "traces",
] as const);

export const REQUIREMENT_RISKS = Object.freeze([
  "low",
  "medium",
  "high",
] as const);

export const REQUIREMENT_VERIFY_METHODS = Object.freeze([
  "analysis",
  "demonstration",
  "inspection",
  "test",
] as const);

/** Accept official DB display names and the existing palette's two short
 * aliases. Never silently reinterpret a mismatching stored business type. */
export function requirementDeclarationForData(
  kind: string,
  value: unknown,
): string {
  const declaration = requirementTypeForKind(kind);
  if (!declaration) throw new TypeError("MERMAID_REQUIREMENT_KIND_INVALID");
  if (value === undefined) return declaration;
  if (typeof value !== "string" || !value.trim())
    throw new TypeError("MERMAID_REQUIREMENT_TYPE_INVALID");
  const normalized = value.replace(/[\s_-]/g, "").toLowerCase();
  if (
    normalized !== declaration.toLowerCase() &&
    !(kind === "functional-requirement" && normalized === "functional") &&
    !(kind === "performance-requirement" && normalized === "performance")
  )
    throw new TypeError("MERMAID_REQUIREMENT_TYPE_INVALID");
  return declaration;
}
