/** Resource-free, target-local presentation. Never GraphJson or T37 data. */
export interface FlowLabelDomTree {
  readonly namespace: "svg" | "html";
  readonly tag: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly styles: readonly {
    readonly name: string;
    readonly value: string;
    readonly important: boolean;
  }[];
  readonly children: readonly (FlowLabelDomTree | string)[];
}

export const FLOW_LABEL_DOM_STYLES = Object.freeze([
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant",
  "font-stretch",
  "font-kerning",
  "font-feature-settings",
  "font-variation-settings",
  "font-synthesis",
  "line-height",
  "white-space",
  "letter-spacing",
  "word-spacing",
  "text-anchor",
  "direction",
  "unicode-bidi",
  "text-align",
  "text-indent",
  "text-transform",
  "text-decoration",
  "display",
  "vertical-align",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "width",
  "min-width",
  "max-width",
  "height",
  "min-height",
  "max-height",
  "box-sizing",
  "overflow",
  "overflow-wrap",
  "word-break",
  "hyphens",
  "tab-size",
]);

export const FLOW_LABEL_DOM_EXPANDED_STYLES = Object.freeze([
  "overflow-x",
  "overflow-y",
  "font-variant-ligatures",
  "font-variant-caps",
  "font-variant-numeric",
  "font-variant-east-asian",
  "font-variant-position",
  "font-variant-alternates",
  "font-variant-emoji",
  "font-synthesis-weight",
  "font-synthesis-style",
  "font-synthesis-small-caps",
  "white-space-collapse",
  "text-wrap-mode",
  "text-wrap-style",
  "text-decoration-line",
  "text-decoration-style",
  "text-decoration-color",
  "text-decoration-thickness",
]);

const namespaces = {
  svg: "http://www.w3.org/2000/svg",
  html: "http://www.w3.org/1999/xhtml",
};

export const FLOW_LABEL_DOM_INK_STYLES: readonly string[] = Object.freeze([
  "color",
  "fill",
]);

const fail = (reason: string): never => {
  throw new Error(`FLOW_LABEL_TREE: ${reason}`);
};

// A quoted family name is literal text, not a dynamic CSS lookup. Keep
// resource, escape and declaration checks independent of string quoting.
function hasDynamicStyle(name: string, value: string): boolean {
  if (!/(?:var|env)\s*\(/i.test(value)) return false;
  if (name !== "font-family") return true;
  const outside = value.replace(/"[^"]*"|'[^']*'/g, " ");
  return /["']|(?:var|env)\s*\(/i.test(outside);
}

const validTextOpacity = (node: FlowLabelDomTree, value: string): boolean =>
  node.namespace === "svg" &&
  node.tag === "text" &&
  /^(?:0(?:\.\d+)?|1(?:\.0+)?|\.\d+)$/.test(value);

const keys = (value: object, expected: readonly string[]) => {
  const actual = Object.keys(value);
  if (
    actual.length !== expected.length ||
    actual.some((k) => !expected.includes(k))
  )
    fail("unexpected fields");
};

/** Validate descriptors before any property read; bound work for untrusted DTOs. */
export function assertFlowLabelPureData(value: unknown): void {
  let count = 0,
    bytes = 0;
  const visit = (v: unknown, depth: number, ancestors: Set<object>): void => {
    if (++count > 100000 || depth > 80) fail("data limit");
    if (typeof v === "string") {
      bytes += v.length;
      if (
        bytes > 2000000 ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(v) ||
        /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/u.test(
          v,
        )
      )
        fail("invalid XML string or data limit");
      return;
    }
    if (
      v === null ||
      typeof v === "boolean" ||
      (typeof v === "number" && Number.isFinite(v))
    )
      return;
    if (!v || typeof v !== "object" || ancestors.has(v))
      fail("pure data required");
    const obj = v as object,
      array = Array.isArray(obj),
      prototype = Object.getPrototypeOf(obj);
    if (
      array
        ? prototype !== Array.prototype
        : prototype !== Object.prototype && prototype !== null
    )
      fail("plain data required");
    const own = Reflect.ownKeys(obj);
    if (array && own.length !== (obj as unknown[]).length + 1)
      fail("dense arrays required");
    ancestors.add(obj);
    for (const key of own) {
      if (array && key === "length") continue;
      if (
        typeof key !== "string" ||
        (array &&
          (!/^(0|[1-9][0-9]*)$/.test(key) ||
            Number(key) >= (obj as unknown[]).length))
      )
        fail("invalid key");
      const descriptor = Object.getOwnPropertyDescriptor(obj, key)!;
      if (!descriptor.enumerable || !Object.hasOwn(descriptor, "value"))
        fail("accessor or hidden field");
      visit(descriptor.value, depth + 1, ancestors);
    }
    ancestors.delete(obj);
  };
  visit(value, 0, new Set());
}

export function assertFlowLabelDomTree(
  tree: FlowLabelDomTree,
  useHtmlLabels?: boolean,
): void {
  assertFlowLabelPureData(tree);
  const visit = (
    node: FlowLabelDomTree | string,
    parent?: FlowLabelDomTree,
  ): void => {
    if (typeof node === "string") return;
    if (!node || typeof node !== "object" || Array.isArray(node))
      fail("invalid tree");
    keys(node, ["namespace", "tag", "attributes", "styles", "children"]);
    const allowed =
      node.namespace === "svg"
        ? ["foreignObject", "text", "tspan"]
        : node.namespace === "html"
          ? ["div", "span", "p", "br", "strong", "b", "em", "i", "code"]
          : [];
    if (
      !allowed.includes(node.tag) ||
      !Array.isArray(node.children) ||
      !Array.isArray(node.styles) ||
      !node.attributes ||
      typeof node.attributes !== "object" ||
      Array.isArray(node.attributes)
    )
      fail("invalid element");
    if (
      (parent &&
        ((parent.namespace === "html" && node.namespace !== "html") ||
          (parent.namespace === "svg" &&
            parent.tag !== "foreignObject" &&
            (node.namespace !== "svg" || node.tag !== "tspan")) ||
          (parent.tag === "foreignObject" && node.namespace !== "html"))) ||
      (node.tag === "br" && node.children.length)
    )
      fail("invalid child namespace or nesting");
    for (const [name, value] of Object.entries(node.attributes)) {
      if (
        typeof value !== "string" ||
        ![
          "class",
          "xmlns",
          "xml:space",
          "width",
          "height",
          "x",
          "y",
          "dy",
          "text-anchor",
          "font-weight",
          "font-style",
          "font-size",
          "font-family",
          "fill",
          "dominant-baseline",
          "alignment-baseline",
          "position",
          "dominant-baseline",
          "alignment-baseline",
          "opacity",
        ].includes(name)
      )
        fail("unsupported attribute");
      if (name === "opacity" && !validTextOpacity(node, value))
        fail("invalid SVG text opacity");
      if (
        name === "position" &&
        (node.namespace !== "svg" ||
          node.tag !== "foreignObject" ||
          value !== "fixed")
      )
        fail("invalid foreignObject position");
      if (
        ["dominant-baseline", "alignment-baseline"].includes(name) &&
        (node.namespace !== "svg" ||
          ![
            "auto",
            "baseline",
            "before-edge",
            "text-before-edge",
            "middle",
            "central",
            "after-edge",
            "text-after-edge",
            "ideographic",
            "alphabetic",
            "hanging",
            "mathematical",
            "inherit",
          ].includes(value))
      )
        fail("invalid SVG text baseline");
      if (
        name === "xml:space" &&
        (node.namespace !== "svg" || !["default", "preserve"].includes(value))
      )
        fail("invalid XML space policy");
      if (name === "xmlns" && value !== namespaces[node.namespace])
        fail("namespace substitution");
      if (
        name === "font-size" &&
        (!/^(?:\d+\.?\d*|\.\d+)(?:px|pt|em|rem|%)?$/.test(value) ||
          parseFloat(value) <= 0)
      )
        fail("invalid font size");
      if (
        name === "font-family" &&
        (!value.trim() ||
          /[;{}<>\\@!\u0000-\u001f]|\/\*|\*\/|url\s*\(|expression\s*\(|var\s*\(/i.test(
            value,
          ))
      )
        fail("invalid font family");
      if (
        name === "fill" &&
        !/^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.e,%+\-\s/]+\)|[a-z]{3,20})$/i.test(
          value,
        )
      )
        fail("invalid fill");
      if (
        ["dominant-baseline", "alignment-baseline"].includes(name) &&
        ![
          "auto",
          "baseline",
          "central",
          "middle",
          "hanging",
          "alphabetic",
          "ideographic",
          "mathematical",
          "text-before-edge",
          "text-after-edge",
          "before-edge",
          "after-edge",
          "inherit",
        ].includes(value)
      )
        fail("invalid baseline");
      if (
        ["width", "height", "x", "y", "dy"].includes(name) &&
        (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:px|em|%)?$/i.test(value) ||
          !Number.isFinite(parseFloat(value)) ||
          (["width", "height"].includes(name) && parseFloat(value) < 0))
      )
        fail("invalid coordinate");
      if (
        (name === "text-anchor" &&
          !["start", "middle", "end"].includes(value)) ||
        (name === "font-style" &&
          !["normal", "italic", "oblique"].includes(value)) ||
        (name === "font-weight" &&
          !/^(?:normal|bold|bolder|lighter|[1-9]\d{0,2})$/.test(value))
      )
        fail("invalid presentation attribute");
    }
    const seen = new Set<string>();
    for (const style of node.styles) {
      if (!style || typeof style !== "object") fail("invalid CSS");
      keys(style, ["name", "value", "important"]);
      if (
        typeof style.name !== "string" ||
        typeof style.value !== "string" ||
        typeof style.important !== "boolean" ||
        seen.has(style.name) ||
        ![
          ...FLOW_LABEL_DOM_STYLES,
          ...FLOW_LABEL_DOM_EXPANDED_STYLES,
          ...FLOW_LABEL_DOM_INK_STYLES,
          "opacity",
        ].includes(style.name) ||
        /[;{}<>\\@!\u0000-\u001f]|\/\*|\*\/|url\s*\(|expression\s*\(/i.test(
          style.value,
        ) ||
        hasDynamicStyle(style.name, style.value)
      )
        fail("unsupported CSS");
      if (style.name === "opacity" && !validTextOpacity(node, style.value))
        fail("invalid SVG text opacity");
      if (
        FLOW_LABEL_DOM_INK_STYLES.includes(style.name) &&
        !/^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla|lab|lch|oklab|oklch)\([0-9.e,%+\-\s/]+\)|color\((?:srgb|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz(?:-d50|-d65)?)\s+[0-9.e%+\-\s/]+\)|[a-z]{3,20})$/i.test(
          style.value,
        )
      )
        fail("unsupported ink color");
      seen.add(style.name);
    }
    for (const child of node.children) visit(child, node);
  };
  visit(tree);
  if (
    tree.namespace !== "svg" ||
    !["foreignObject", "text"].includes(tree.tag) ||
    (useHtmlLabels !== undefined &&
      tree.tag !== (useHtmlLabels ? "foreignObject" : "text"))
  )
    fail("invalid label root");
}

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\r/g, "&#13;")
    .replace(/\n/g, "&#10;")
    .replace(/\t/g, "&#9;");

/** Real XML elements preserve HTML/SVG mixed text and shaping; no text redraw. */
export function serializeFlowLabelDomTree(tree: FlowLabelDomTree): string {
  assertFlowLabelDomTree(tree);
  const write = (node: FlowLabelDomTree | string): string => {
    if (typeof node === "string") return escapeXml(node);
    const attributes = Object.entries(node.attributes)
      .filter(([k]) => k !== "xmlns")
      .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
      .join("");
    const style = node.styles.length
      ? ` style="${escapeXml(node.styles.map((s) => `${s.name}:${s.value}${s.important ? "!important" : ""}`).join(";"))}"`
      : "";
    return `<${node.tag} xmlns="${namespaces[node.namespace]}"${attributes}${style}>${node.children.map(write).join("")}</${node.tag}>`;
  };
  return write(tree);
}
