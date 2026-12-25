import { parseFlowLabelAuthorTextPaint } from "./flow-label-author-ink.js";
import { parseFlowLabelThemeTextPaint } from "./flow-label-theme-ink.js";

export interface FlowLabelPresentation {
  readonly label: string;
  readonly labelType?: "text" | "markdown";
  readonly presentationKey: string;
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly fontWeight?: number;
  readonly useHtmlLabels?: boolean;
  readonly wrappingWidth?: number;
  readonly minWidth?: number;
  readonly markdownAutoWrap?: boolean;
  /** Canonical author declarations for target-local label paint, not ink. */
  readonly authorTextPaint?: string;
  /** Canonical theme declarations for temporary presentation, not ink. */
  readonly themeTextPaint?: string;
}

export interface FlowLabelRequest extends Required<FlowLabelPresentation> {
  readonly key: string;
}

export interface FlowLabelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly left?: number;
  readonly top?: number;
}

export interface FlowLabelMeasurement {
  readonly requestKey: string;
  readonly rendererVersion: "mermaid@12.2.0";
  /** Effective labelHelper bbox, including its SVG/HTML minWidth policy. */
  readonly bbox: FlowLabelBox;
}

const fail = (reason: string): never => {
  throw new Error(`FLOW_LABEL_MEASUREMENT: ${reason}`);
};

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Resource-free basic HTML/Markdown is deliberate. Never insert resource
 * markup into a live measurement DOM and then discover it was unsupported.
 * Encoded markup and private parser entity placeholders need a separate proof.
 */
function assertTextOnly(label: string): void {
  if (/\$\$|\bfa[a-z]*:|\bicon:|ﬂ°|&(?:lt|#0*60|#x0*3c);?/i.test(label))
    fail("unsupported resource or encoded markup");
  for (const tag of label.matchAll(/<\s*\/?\s*[a-z][^>]*(?:>|$)/gi)) {
    if (!/^<\/?(?:p|br|strong|b|em|i|span)\s*\/?>$/i.test(tag[0]))
      fail("unsupported HTML tag or attributes");
  }
}

export function createFlowLabelRequest(
  input: FlowLabelPresentation,
): FlowLabelRequest {
  const {
    label,
    labelType = "text",
    presentationKey,
    fontFamily,
    fontSize,
    fontWeight = 400,
    useHtmlLabels = true,
    wrappingWidth = 120,
    minWidth = 0,
    markdownAutoWrap = true,
    authorTextPaint = "",
    themeTextPaint = "",
  } = input;
  if (
    typeof label !== "string" ||
    !["text", "markdown"].includes(labelType) ||
    typeof presentationKey !== "string" ||
    !presentationKey ||
    typeof fontFamily !== "string" ||
    !fontFamily.trim() ||
    /[\u0000-\u001f]/.test(fontFamily) ||
    !finite(fontSize) ||
    fontSize <= 0 ||
    !finite(fontWeight) ||
    fontWeight < 100 ||
    fontWeight > 900 ||
    !finite(wrappingWidth) ||
    wrappingWidth <= 0 ||
    !finite(minWidth) ||
    minWidth < 0 ||
    typeof useHtmlLabels !== "boolean" ||
    typeof markdownAutoWrap !== "boolean"
  )
    fail("invalid presentation");
  assertTextOnly(label);
  parseFlowLabelAuthorTextPaint(authorTextPaint);
  parseFlowLabelThemeTextPaint(themeTextPaint);
  const value = {
    label,
    labelType,
    presentationKey,
    fontFamily,
    fontSize,
    fontWeight,
    useHtmlLabels,
    wrappingWidth,
    minWidth,
    markdownAutoWrap,
    authorTextPaint,
    themeTextPaint,
  };
  return Object.freeze({
    ...value,
    key: JSON.stringify(["flow-label-v1", value]),
  });
}

export function validateFlowLabelMeasurement(
  request: FlowLabelRequest,
  result: FlowLabelMeasurement,
): void {
  const b = result?.bbox;
  if (
    !result ||
    Object.keys(result).some(
      (k) => !["requestKey", "rendererVersion", "bbox"].includes(k),
    ) ||
    result.requestKey !== request.key ||
    result.rendererVersion !== "mermaid@12.2.0" ||
    !b ||
    Object.keys(b).some(
      (k) => !["x", "y", "width", "height", "left", "top"].includes(k),
    ) ||
    ![b.x, b.y, b.width, b.height].every(finite) ||
    b.width < (request.label ? request.minWidth : 0) ||
    b.height < 0
  )
    fail("invalid or stale result");
  if (request.useHtmlLabels) {
    if (!finite(b.left) || !finite(b.top) || b.left !== b.x || b.top !== b.y)
      fail("HTML bbox requires left/top");
  } else if (b.left !== undefined || b.top !== undefined)
    fail("SVG bbox must retain local x/y semantics");
}
