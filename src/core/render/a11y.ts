import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";

export type A11yThemeIssue = {
  readonly code: string;
  readonly severity: "warning";
  readonly message: string;
  readonly jsonPointer: string;
};

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export interface GraphA11yComponentDescription {
  readonly id: string;
  readonly kind: string;
  readonly role: "group" | "button";
  readonly tabindex: 0 | -1;
  readonly label: string;
  readonly description: string | null;
  readonly parentId: string | null;
  readonly objectIds: readonly string[];
  readonly portIds: readonly string[];
}

export interface GraphA11yConnectionDescription {
  readonly id: string;
  readonly label: string | null;
  readonly sourceComponentId: string;
  readonly targetComponentId: string;
}

export interface GraphA11yDescription {
  readonly role: "img";
  readonly label: string;
  readonly description: string;
  readonly titleId: string;
  readonly descriptionId: string;
  readonly summary: string;
  readonly components: readonly GraphA11yComponentDescription[];
  readonly connections: readonly GraphA11yConnectionDescription[];
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(CONTROL_CHARACTERS, "").trim();
  return cleaned.length > 0 ? cleaned : null;
}

function textValue(value: unknown, fallback: string): string {
  return cleanText(value) ?? fallback;
}

function stableId(prefix: string, documentId: string): string {
  const normalized = documentId
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${prefix}-${normalized || "document"}`;
}

function componentRole(kind: string): "group" | "button" {
  return /(?:process|action|task|decision|step)$/.test(kind)
    ? "button"
    : "group";
}

function firstObjectText(
  data: GraphJsonV1["components"][number]["data"],
): string | null {
  const objects = data.objects;
  if (!Array.isArray(objects)) return null;
  for (const object of objects) {
    if (object === null || typeof object !== "object" || Array.isArray(object))
      continue;
    for (const field of ["label", "name", "title", "text"] as const) {
      const value = cleanText(object[field]);
      if (value !== null) return value;
    }
  }
  return null;
}

function componentLabel(component: GraphJsonV1["components"][number]): string {
  return textValue(
    component.data.label,
    textValue(
      component.data.title,
      textValue(
        component.data.name,
        textValue(
          component.data.text,
          firstObjectText(component.data) ?? component.kind,
        ),
      ),
    ),
  );
}

function objectIds(
  data: GraphJsonV1["components"][number]["data"],
): readonly string[] {
  const objects = data.objects;
  if (!Array.isArray(objects)) return [];
  return objects.flatMap((item) => {
    if (item === null || typeof item !== "object" || Array.isArray(item))
      return [];
    const id = item.id;
    return typeof id === "string" && id.length > 0 ? [id] : [];
  });
}

function connectionLabel(
  data: GraphJsonV1["connections"][number]["data"],
): string | null {
  return (
    cleanText(data.label) ??
    cleanText(data.title) ??
    cleanText(data.name) ??
    cleanText(data.text)
  );
}

/**
 * Produces the deterministic accessibility contract consumed by the DOM renderer.
 * It is a pure mapping from GraphJson v1 and contains no editor-only shortcuts.
 */
export function describeGraphForA11y(
  documentValue: GraphJsonV1,
): GraphA11yDescription {
  const label = textValue(
    documentValue.metadata.accessibility?.name,
    textValue(documentValue.metadata.title, documentValue.id),
  );
  const description = textValue(
    documentValue.metadata.accessibility?.description,
    textValue(documentValue.metadata.description, label),
  );
  const components = documentValue.components.map((component) => ({
    id: component.id,
    kind: component.kind,
    role: componentRole(component.kind),
    tabindex: 0 as const,
    label: componentLabel(component),
    description: cleanText(component.data.description),
    parentId: component.placement.parentId,
    objectIds: objectIds(component.data),
    portIds: component.ports.map((port) => port.id),
  }));
  const connections = documentValue.connections.map((connection) => ({
    id: connection.id,
    label: connectionLabel(connection.data),
    sourceComponentId: connection.source.componentId,
    targetComponentId: connection.target.componentId,
  }));
  return {
    role: "img",
    label,
    description,
    titleId: stableId("graphjson-title", documentValue.id),
    descriptionId: stableId("graphjson-description", documentValue.id),
    summary: `${components.length} 个语义组件，${connections.length} 条连接`,
    components,
    connections,
  };
}

function hexChannel(value: string, offset: number): number | undefined {
  const expanded =
    value.length === 4
      ? value
          .slice(1)
          .split("")
          .map((char) => char + char)
          .join("")
      : value.slice(1);
  const channel = Number.parseInt(expanded.slice(offset, offset + 2), 16);
  return Number.isFinite(channel) ? channel : undefined;
}

function relativeLuminance(color: string): number | undefined {
  if (!HEX_COLOR.test(color)) return undefined;
  const channels = [
    hexChannel(color, 0),
    hexChannel(color, 2),
    hexChannel(color, 4),
  ];
  if (channels.some((channel) => channel === undefined)) return undefined;
  const [r, g, b] = channels.map((channel) => {
    const value = channel! / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function issue(
  code: string,
  severity: "warning",
  message: string,
  jsonPointer: string,
): A11yThemeIssue {
  return Object.freeze({ code, severity, message, jsonPointer });
}

/**
 * Checks only explicit theme text/background pairs. CSS variables and gradients are
 * reported as unverifiable rather than being guessed or treated as failures.
 */
export function validateA11yThemeContrast(theme: {
  readonly tokens: Readonly<Record<string, unknown>>;
}): readonly A11yThemeIssue[] {
  const background = cleanText(theme.tokens.background);
  const text = cleanText(theme.tokens.text);
  const backgroundLuminance = background
    ? relativeLuminance(background)
    : undefined;
  const textLuminance = text ? relativeLuminance(text) : undefined;
  if (backgroundLuminance === undefined || textLuminance === undefined) {
    return Object.freeze([
      issue(
        "UNVERIFIABLE_TEXT_CONTRAST",
        "warning",
        "Text and background contrast cannot be verified because both must be #RGB or #RRGGBB colors.",
        "/theme/tokens",
      ),
    ]);
  }
  const lighter = Math.max(backgroundLuminance, textLuminance);
  const darker = Math.min(backgroundLuminance, textLuminance);
  const contrast = (lighter + 0.05) / (darker + 0.05);
  if (contrast >= 4.5) return Object.freeze([]);
  return Object.freeze([
    issue(
      "LOW_TEXT_CONTRAST",
      "warning",
      `Text color ${text} on background ${background} has contrast ${contrast.toFixed(2)}:1; expected at least 4.5:1.`,
      "/theme/tokens",
    ),
  ]);
}
