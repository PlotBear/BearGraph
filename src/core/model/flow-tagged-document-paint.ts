import rough from "roughjs";
import { assertFlowLabelPureData } from "./flow-label-dom-tree.js";
import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { flowTaggedDocumentPaths } from "../shapes/flow-tagged-document.js";

/** Temporary view data only. Neither canonical GraphJson nor a T37 fact. */
export interface FlowTaggedDocumentPaint {
  readonly kind:
    | "flow-tagged-document-paint-v1"
    | "flow-tagged-document-paint-v2"
    | "flow-tagged-document-paint-v3"
    | "flow-tagged-document-paint-v4";
  readonly sourceKey: string;
  /** v2+ only; one ephemeral drawing, never an author/persistence fact. */
  readonly random?: FlowTaggedDocumentRandom;
  /** v3+ only: exact source-runtime coordinates, never canonical geometry. */
  readonly geometry?: FlowTaggedDocumentGeometry;
  readonly rough: {
    readonly fill: string;
    readonly stroke: string;
    readonly strokeWidth: number;
  };
  readonly style: {
    readonly fill: string;
    readonly stroke:
      | string
      | {
          readonly kind: "linear-gradient";
          readonly start: string;
          readonly stop: string;
        };
    readonly strokeWidth: number;
    readonly fillOpacity: number;
    readonly strokeOpacity: number;
    readonly dash: readonly number[];
  };
  readonly effect:
    | { readonly kind: "none" }
    | { readonly kind: "css-drop-shadow"; readonly value: string }
    | { readonly kind: "offset-shadow"; readonly floodColor: string };
}

export interface FlowTaggedDocumentGeometry {
  readonly contextKey: string;
  readonly reference: Readonly<{ width: number; height: number }>;
  /** 54 coordinate pairs per role, canonical little-endian Float64 Base64. */
  readonly body: string;
  readonly tag: string;
  /** v4 only: keep the pinned outer transform separate from DOM centering. */
  readonly frame?: Readonly<{ x: number; y: number; translateY: number }>;
}

export interface FlowTaggedDocumentRandom {
  readonly seed: number;
  /** Canonical Base64 little-endian Float64. Arrays remain readable for
   * snapshots created by the first v2 runtime; new drawings use strings. */
  readonly body: string | readonly number[];
  readonly tag: string | readonly number[];
}

const fail = (reason: string): never => {
  throw new Error(`FLOW_TAGGED_PAINT: ${reason}`);
};

const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

function exact(
  value: unknown,
  fields: readonly string[],
): asserts value is Record<string, unknown> {
  if (
    !record(value) ||
    Object.keys(value).length !== fields.length ||
    fields.some((k) => !Object.hasOwn(value, k))
  )
    fail("invalid closed fields");
}

export function isFlowTaggedDocumentPaintColor(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.,%+\-\s/]+\)|[a-z]{3,20})$/i.test(
      value,
    ) &&
    !/^(?:currentcolor|inherit|initial|unset|revert|revert-layer)$/i.test(value)
  );
}

function color(value: unknown): asserts value is string {
  if (!isFlowTaggedDocumentPaintColor(value)) fail("unsupported solid color");
}

function number(value: unknown, max: number): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > max
  )
    fail("invalid numeric paint");
}

function validDropShadow(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > 256 ||
    !value.startsWith("drop-shadow(") ||
    !value.endsWith(")")
  )
    return false;
  const body = value.slice(12, -1),
    tokens =
      body.match(
        /(?:rgba?|hsla?)\([0-9.,%+\-\s/]+\)|#[0-9a-f]{3,8}|[a-z]+|[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:px)?/gi,
      ) ?? [];
  if (
    tokens.join("").replace(/\s/g, "") !== body.replace(/\s/g, "") ||
    tokens.length < 3 ||
    tokens.length > 4
  )
    return false;
  const colors = tokens.filter((t) => isFlowTaggedDocumentPaintColor(t));
  return (
    colors.length === 1 &&
    tokens
      .filter((t) => !colors.includes(t))
      .every(
        (t) =>
          /^[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:px)?$/.test(t) &&
          Math.abs(parseFloat(t)) <= 10000,
      )
  );
}

export function flowTaggedDocumentPaintSourceKey(
  graph: GraphJsonV1,
  componentId: string,
): string {
  const found = graph.components.filter((c) => c.id === componentId),
    c = found[0];
  if (
    graph.metadata.diagramType !== "flowchart" ||
    found.length !== 1 ||
    c?.semanticFamily !== "flowchart" ||
    c.semanticKind !== "node" ||
    (c.layout.nodeShape ?? c.data.shape) !== "tagged-document"
  )
    fail("unverified component scope");
  const source = [
    "flow-tagged-paint-source-v1",
    graph.id,
    componentId,
    graph.metadata.mermaidConfig?.value ?? {},
    c!.style,
  ];
  assertFlowLabelPureData(source);
  return JSON.stringify(source);
}

export function assertFlowTaggedDocumentPaint(
  value: unknown,
  sourceKey?: string,
  placement?: {
    readonly contextKey: string;
    readonly bounds: {
      readonly width: number;
      readonly height: number;
      readonly x?: number;
      readonly y?: number;
    };
  },
): asserts value is FlowTaggedDocumentPaint {
  assertFlowLabelPureData(value);
  const version = record(value) ? value.kind : undefined;
  const raw =
    version === "flow-tagged-document-paint-v3" ||
    version === "flow-tagged-document-paint-v4";
  exact(value, [
    "kind",
    "sourceKey",
    "rough",
    "style",
    "effect",
    ...(version === "flow-tagged-document-paint-v2" || raw ? ["random"] : []),
    ...(raw ? ["geometry"] : []),
  ]);
  if (
    ![
      "flow-tagged-document-paint-v1",
      "flow-tagged-document-paint-v2",
      "flow-tagged-document-paint-v3",
      "flow-tagged-document-paint-v4",
    ].includes(String(value.kind)) ||
    typeof value.sourceKey !== "string" ||
    !value.sourceKey ||
    value.sourceKey.length > 131072 ||
    (sourceKey !== undefined && value.sourceKey !== sourceKey)
  )
    fail("stale or invalid source");
  if (raw) {
    assertGeometry(value.geometry, version === "flow-tagged-document-paint-v4");
    if (
      placement &&
      (value.geometry.contextKey !== placement.contextKey ||
        value.geometry.reference.width !== placement.bounds.width ||
        value.geometry.reference.height !== placement.bounds.height)
    )
      fail("stale geometry context");
    if (
      placement &&
      version === "flow-tagged-document-paint-v4" &&
      (value.geometry.frame!.x !== placement.bounds.x ||
        value.geometry.frame!.y !== placement.bounds.y)
    )
      fail("stale geometry frame");
  }
  if (version === "flow-tagged-document-paint-v2" || raw) {
    exact(value.random, ["seed", "body", "tag"]);
    if (
      typeof value.random.seed !== "number" ||
      !Number.isFinite(value.random.seed)
    )
      fail("invalid random seed");
    for (const name of ["body", "tag"]) {
      readRandomTape(value.random[name]);
    }
  }
  exact(value.rough, ["fill", "stroke", "strokeWidth"]);
  color(value.rough.fill);
  color(value.rough.stroke);
  number(value.rough.strokeWidth, 10000);
  exact(value.style, [
    "fill",
    "stroke",
    "strokeWidth",
    "fillOpacity",
    "strokeOpacity",
    "dash",
  ]);
  color(value.style.fill);
  if (typeof value.style.stroke === "string") color(value.style.stroke);
  else {
    exact(value.style.stroke, ["kind", "start", "stop"]);
    if (value.style.stroke.kind !== "linear-gradient")
      fail("unsupported paint server");
    color(value.style.stroke.start);
    color(value.style.stroke.stop);
  }
  number(value.style.strokeWidth, 10000);
  number(value.style.fillOpacity, 1);
  number(value.style.strokeOpacity, 1);
  const dash = value.style.dash,
    effect = value.effect;
  if (!Array.isArray(dash) || dash.length > 128) return fail("invalid dash");
  dash.forEach((v) => number(v, 10000));
  if (!record(effect)) return fail("invalid effect");
  if (effect.kind === "none") exact(effect, ["kind"]);
  else if (effect.kind === "offset-shadow") {
    exact(effect, ["kind", "floodColor"]);
    color(effect.floodColor);
  } else if (effect.kind === "css-drop-shadow") {
    exact(effect, ["kind", "value"]);
    if (!validDropShadow(effect.value)) fail("unsupported CSS shadow");
  } else fail("unsupported effect");
}

function roughOptions(
  p: FlowTaggedDocumentPaint["rough"],
  dash: readonly number[],
  seed: number,
) {
  return {
    roughness: 0,
    fillStyle: "solid",
    fill: p.fill,
    stroke: p.stroke,
    strokeWidth: p.strokeWidth,
    fillWeight: 1.5,
    hachureGap: 1.5,
    fillLineDash: [0, 0],
    strokeLineDash: [...dash],
    seed,
  };
}

const base64Alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function encodeBase64(bytes: Uint8Array): string {
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const bits =
      (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    result +=
      base64Alphabet[(bits >>> 18) & 63]! +
      base64Alphabet[(bits >>> 12) & 63]! +
      (i + 1 < bytes.length ? base64Alphabet[(bits >>> 6) & 63] : "=") +
      (i + 2 < bytes.length ? base64Alphabet[bits & 63] : "=");
  }
  return result;
}

function geometryPoints(
  value: unknown,
): readonly (readonly [number, number])[] {
  // The fixed topology is part of this version, not an arbitrary SVG input.
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]{1152}$/.test(value))
    return fail("invalid raw geometry encoding");
  const bytes = new Uint8Array(864);
  for (let i = 0, at = 0; i < value.length; i += 4) {
    const bits =
      (base64Alphabet.indexOf(value[i]!) << 18) |
      (base64Alphabet.indexOf(value[i + 1]!) << 12) |
      (base64Alphabet.indexOf(value[i + 2]!) << 6) |
      base64Alphabet.indexOf(value[i + 3]!);
    bytes[at++] = bits >>> 16;
    bytes[at++] = bits >>> 8;
    bytes[at++] = bits;
  }
  const data = new DataView(bytes.buffer);
  const points = Array.from(
    { length: 54 },
    (_, i): readonly [number, number] => [
      data.getFloat64(i * 16, true),
      data.getFloat64(i * 16 + 8, true),
    ],
  );
  if (
    points.some((p) =>
      p.some((v) => !Number.isFinite(v) || Math.abs(v) > 10000000),
    )
  )
    fail("invalid raw geometry coordinates");
  return points;
}

function geometryBounds(
  body: readonly (readonly [number, number])[],
  tag: readonly (readonly [number, number])[],
) {
  const all = [...body, ...tag],
    xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]),
    x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function assertGeometry(
  value: unknown,
  framed = false,
): asserts value is FlowTaggedDocumentGeometry {
  exact(value, [
    "contextKey",
    "reference",
    "body",
    "tag",
    ...(framed ? ["frame"] : []),
  ]);
  if (
    typeof value.contextKey !== "string" ||
    !value.contextKey ||
    value.contextKey.length > 131072
  )
    fail("invalid geometry context");
  exact(value.reference, ["width", "height"]);
  for (const n of [value.reference.width, value.reference.height]) {
    number(n, 10000000);
    if (n === 0) fail("empty geometry reference");
  }
  const bounds = geometryBounds(
    geometryPoints(value.body),
    geometryPoints(value.tag),
  );
  if (bounds.width <= 0 || bounds.height <= 0) fail("empty raw geometry");
  if (framed) {
    exact(value.frame, ["x", "y", "translateY"]);
    if (
      Object.values(value.frame).some(
        (v) =>
          typeof v !== "number" ||
          !Number.isFinite(v) ||
          Math.abs(v) > 10000000,
      )
    )
      fail("invalid raw frame");
  }
}

function readRandomTape(value: unknown): readonly number[] {
  let tape: unknown = value;
  if (typeof value === "string") {
    if (
      !value ||
      value.length > 87384 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
        value,
      )
    )
      return fail("invalid encoded random tape");
    const length =
      (value.length / 4) * 3 -
      (value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0);
    if (!length || length % 8 || length > 8192 * 8)
      return fail("invalid encoded random length");
    const bytes = new Uint8Array(length);
    for (let i = 0, at = 0; i < value.length; i += 4) {
      const values = Array.from(value.slice(i, i + 4), (c) =>
        Math.max(0, base64Alphabet.indexOf(c)),
      );
      const bits =
        (values[0]! << 18) |
        (values[1]! << 12) |
        (values[2]! << 6) |
        values[3]!;
      bytes[at++] = bits >>> 16;
      if (at < length) bytes[at++] = bits >>> 8;
      if (at < length) bytes[at++] = bits;
    }
    if (encodeBase64(bytes) !== value)
      return fail("noncanonical encoded random tape");
    const data = new DataView(bytes.buffer);
    tape = Array.from({ length: length / 8 }, (_, i) =>
      data.getFloat64(i * 8, true),
    );
  }
  if (
    !Array.isArray(tape) ||
    tape.length < 1 ||
    tape.length > 8192 ||
    tape.some(
      (v) => typeof v !== "number" || !Number.isFinite(v) || v < 0 || v >= 1,
    )
  )
    return fail("invalid random tape");
  return tape as number[];
}

const escape = (v: string): string =>
  v
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

function namespace(
  paint: FlowTaggedDocumentPaint,
  target: readonly unknown[],
): string {
  let hash = 0xcbf29ce484222325n;
  for (const c of JSON.stringify([paint, target]))
    hash = BigInt.asUintN(
      64,
      (hash ^ BigInt(c.charCodeAt(0))) * 0x100000001b3n,
    );
  return "flow-tagged-" + hash.toString(16);
}

/** Pinned RoughJS 4.6.6 paths, normal CSS override policy, shared ancestor
 * effect. All target-local geometry remains runtime-only. */
export function serializeFlowTaggedDocumentPaint(
  input: unknown,
  width: number,
  height: number,
  x = 0,
  y = 0,
  resourceScope = "",
): string {
  assertFlowTaggedDocumentPaint(input);
  const p = input;
  if (
    ![width, height, x, y].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    [width, height, Math.abs(x), Math.abs(y)].some((v) => v > 10000000)
  )
    fail("invalid target bounds");
  if (typeof resourceScope !== "string" || resourceScope.length > 131072)
    fail("invalid resource scope");
  const id = namespace(p, [width, height, x, y, resourceScope]),
    gradient = typeof p.style.stroke === "string" ? undefined : p.style.stroke;
  let defs = gradient
    ? `<linearGradient id="${id}-gradient" gradientUnits="objectBoundingBox" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${escape(gradient.start)}" stop-opacity="1"/><stop offset="100%" stop-color="${escape(gradient.stop)}" stop-opacity="1"/></linearGradient>`
    : "";
  let effect = "";
  if (p.effect.kind === "offset-shadow") {
    defs += `<filter id="${id}-shadow" height="130%" width="130%"><feDropShadow dx="4" dy="4" stdDeviation="0" flood-opacity="0.06" flood-color="${escape(p.effect.floodColor)}"/></filter>`;
    effect = ` filter="url(#${id}-shadow)"`;
  } else if (p.effect.kind === "css-drop-shadow")
    effect = ` style="filter:${escape(p.effect.value)}"`;
  const stroke =
    typeof p.style.stroke === "string"
      ? p.style.stroke
      : `url(#${id}-gradient)`;
  const attrs = `fill="${escape(p.style.fill)}" stroke="${escape(stroke)}" stroke-width="${p.style.strokeWidth}" fill-opacity="${p.style.fillOpacity}" stroke-opacity="${p.style.strokeOpacity}" stroke-dasharray="${p.style.dash.length ? p.style.dash.join(" ") : "none"}" stroke-dashoffset="0" stroke-linecap="butt" stroke-linejoin="miter"`;
  let pathTransform = "";
  let frameTransform = "",
    outerTransform = "";
  let paths: { body: string; tag: string };
  if (p.geometry) {
    const body = geometryPoints(p.geometry.body),
      tag = geometryPoints(p.geometry.tag),
      bounds = geometryBounds(body, tag);
    const natural =
      width === p.geometry.reference.width &&
      height === p.geometry.reference.height;
    const sx = natural ? 1 : width / bounds.width,
      sy = natural ? 1 : height / bounds.height;
    if (natural && p.geometry.frame) {
      frameTransform = `<g data-flow-tagged-document-frame="true" transform="translate(${-p.geometry.frame.x},${-p.geometry.frame.y})">`;
      outerTransform = ` transform="translate(0,${p.geometry.frame.translateY})"`;
    } else
      pathTransform = ` transform="matrix(${sx} 0 0 ${sy} ${-bounds.x * sx} ${-bounds.y * sy})"${natural ? "" : ' vector-effect="non-scaling-stroke"'}`;
    const path = (points: readonly (readonly [number, number])[]) =>
      "M" + points.map((p) => p.join(",")).join(" L") + " Z";
    paths = { body: path(body), tag: path(tag) };
  } else paths = flowTaggedDocumentPaths(width, height);
  const generator = (
    rough as unknown as {
      generator(): import("roughjs/bin/generator.js").RoughGenerator;
    }
  ).generator();
  const role = (name: "body" | "tag"): string => {
    const tape = p.random ? readRandomTape(p.random[name]) : undefined;
    let at = 0;
    const options = {
      ...roughOptions(p.rough, p.style.dash, p.random?.seed ?? 1),
      ...(tape
        ? {
            randomizer: {
              next() {
                if (at >= tape.length) return fail("random tape exhausted");
                return tape[at++]!;
              },
            },
          }
        : {}),
    };
    const result = generator.toPaths(generator.path(paths[name], options));
    if (tape && at !== tape.length) fail("random tape surplus");
    return result
      .map(
        (path, index) =>
          `<path data-tagged-document-part="${name}" data-flow-body-layer="${index}" d="${escape(path.d)}"${pathTransform} ${attrs}/>`,
      )
      .join("");
  };
  return `<g data-flow-tagged-document-paint="${p.kind.slice(-2)}" transform="translate(${x},${y})">${defs ? `<defs>${defs}</defs>` : ""}${frameTransform}<g data-flow-tagged-document-outer="true"${outerTransform}${effect}><g data-flow-tagged-document-role="body">${role("body")}</g>${role("tag")}</g>${frameTransform ? "</g>" : ""}</g>`;
}
