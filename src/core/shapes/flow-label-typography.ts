import { SYSTEM_FONT_FAMILY } from "./typography.js";

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function family(value: unknown): string | undefined {
  return typeof value === "string" &&
    value.trim() &&
    !/[\u0000-\u001f]/.test(value)
    ? value.trim().replace(/;$/, "").trim() || undefined
    : undefined;
}

export interface FlowLabelTypography {
  readonly fontFamily: string;
  readonly fontWeight: number;
}

/** Flowchart look controls shapes and paint, not font identity. Use an
 * explicitly configured font when present; otherwise use the shared system default.
 */
export function flowchartLabelTypography(
  config?: unknown,
  explicit?: { readonly fontFamily?: string; readonly fontWeight?: number },
): FlowLabelTypography | undefined {
  const source = record(config),
    variables = record(source?.themeVariables);
  const fontFamily =
    family(explicit?.fontFamily) ??
    family(variables?.fontFamily) ??
    family(source?.fontFamily) ??
    SYSTEM_FONT_FAMILY;
  const weight = explicit?.fontWeight;
  return {
    fontFamily,
    fontWeight:
      typeof weight === "number" &&
      Number.isFinite(weight) &&
      weight >= 100 &&
      weight <= 900
        ? weight
        : 400,
  };
}
