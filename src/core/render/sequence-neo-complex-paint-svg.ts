import {
  type VectorPart,
  type VectorStyle,
} from "../model/v1/vector-geometry.js";
import {
  sequenceNeoShadowRole,
  SEQUENCE_NEO_CSS_SHADOW,
} from "../model/v1/sequence-neo-complex-paint.js";

type HostPaint = Readonly<
  Pick<VectorStyle, "fill" | "stroke" | "strokeWidth" | "opacity">
>;

const ownerRole = /^(?:note\.body|(?:loop|alt)\.badge)$/;

const reservedSourceRole = /^(?:note\.body|(?:loop|alt)\.badge)\.neo-/;

const sourceRole =
  /^(?:note\.body|(?:loop|alt)\.badge)\.neo-(?:source|css-shadow\.(?:opaque|half))$/;

const fail = (reason: string): never => {
  throw Error("SEQUENCE_NEO_COMPLEX_PAINT: " + reason);
};

function neutralOwnerSource(part: VectorPart): VectorPart | undefined {
  if (
    !ownerRole.test(part.role) ||
    part.geometry.kind !== "group" ||
    !part.geometry.children.some((child) => reservedSourceRole.test(child.role))
  )
    return undefined;
  const child = part.geometry.children[0],
    transform = part.transform;
  if (
    part.geometry.children.length !== 1 ||
    !child ||
    !transform ||
    typeof part.objectId !== "string" ||
    !part.objectId ||
    Object.entries(transform).some(
      ([key, value]) =>
        ![
          "translateX",
          "translateY",
          "scaleX",
          "scaleY",
          "rotationDegrees",
        ].includes(key) || !Number.isFinite(value),
    ) ||
    (transform.rotationDegrees !== undefined &&
      transform.rotationDegrees !== 0) ||
    typeof transform.scaleX !== "number" ||
    transform.scaleX <= 0 ||
    transform.scaleX !== transform.scaleY ||
    part.geometry.transform ||
    Object.keys(part.style).length ||
    part.clip ||
    part.text ||
    part.assetId ||
    part.portId ||
    part.hitRegion ||
    child.componentId !== part.componentId ||
    child.objectId !== part.objectId ||
    !sourceRole.test(child.role) ||
    !child.role.startsWith(part.role + ".neo-")
  )
    return fail("invalid neutral owner");
  return child;
}

/** Reserved source roles are meaningful only inside their exact neutral owner.
 * Validate before host styling/traversal, including clones and direct part SVG.
 * No identity or presentation metadata is added to the persistent contract. */
export function assertSequenceNeoComplexPaintParts(
  parts: readonly VectorPart[],
): void {
  const visit = (part: VectorPart, owner?: VectorPart): void => {
    if (reservedSourceRole.test(part.role)) {
      if (
        !owner ||
        part.componentId !== owner.componentId ||
        part.objectId !== owner.objectId ||
        !part.role.startsWith(owner.role + ".neo-")
      )
        return fail("orphan or substituted effect source");
      sequenceNeoComplexPaintSvg(part);
      return;
    }
    const source = neutralOwnerSource(part);
    if (source) {
      visit(source, part);
      return;
    }
    if (part.geometry.kind === "group")
      part.geometry.children.forEach((child) => visit(child));
  };
  parts.forEach((part) => visit(part));
}

/** Internal host adapter. Route paint to the actual source exactly once;
 * the existing renderer callback retains all color/opacity validation. This
 * changes no public options or persistent VectorPart/GraphJson fields. */
export function sequenceNeoComplexHostPaint(
  part: VectorPart,
  override: HostPaint | undefined,
  paint: (source: VectorPart, override: HostPaint | undefined) => VectorStyle,
): VectorPart | undefined {
  const child = neutralOwnerSource(part);
  if (!child || part.geometry.kind !== "group") return undefined;
  const local =
    override?.strokeWidth !== undefined &&
    Number.isFinite(override.strokeWidth) &&
    override.strokeWidth >= 0
      ? {
          ...override,
          strokeWidth: override.strokeWidth / part.transform!.scaleX!,
        }
      : override;
  const source = Object.freeze({
    ...child,
    style: Object.freeze({ ...paint(child, local) }),
  });
  return Object.freeze({
    ...part,
    geometry: Object.freeze({
      ...part.geometry,
      children: Object.freeze([source]),
    }),
  });
}

/** Put the pinned CSS filter on the actual source element, inside its scale
 * owner and outside no text. CSS performs the real Gaussian/drop-shadow;
 * do not substitute participant feDropShadow or geometric silhouettes. */
export function sequenceNeoComplexPaintSvg(
  part: VectorPart,
): string | undefined {
  if (!reservedSourceRole.test(part.role)) return undefined;
  if (
    !sourceRole.test(part.role) ||
    part.transform ||
    part.clip ||
    part.text ||
    part.assetId ||
    part.portId ||
    part.hitRegion ||
    part.zIndex !== undefined
  )
    return fail("invalid effect source");
  const shadow = sequenceNeoShadowRole(part.role);
  if (shadow === "none") return fail("invalid effect source");
  const number = (value: number): string =>
    Number.isFinite(value) ? String(value) : fail("invalid effect source");
  const filter =
    shadow === undefined
      ? ' data-look="neo"'
      : ` style="filter:${SEQUENCE_NEO_CSS_SHADOW[shadow]}" data-look="neo"`;
  const geometry = part.geometry;
  if (
    part.role.startsWith("note.body.") &&
    geometry.kind === "rect" &&
    geometry.x === 0 &&
    geometry.y === 0 &&
    geometry.width > 0 &&
    geometry.height > 0 &&
    geometry.rx === undefined &&
    geometry.ry === undefined
  ) {
    return `<rect x="${number(geometry.x)}" y="${number(geometry.y)}" width="${number(geometry.width)}" height="${number(geometry.height)}"${filter} data-graphjson-geometry="bounds"/>`;
  }
  if (
    !part.role.startsWith("note.body.") &&
    geometry.kind === "polygon" &&
    geometry.points.length === 5
  ) {
    const [a, b, d, e, f] = geometry.points;
    if (
      !a ||
      !b ||
      !d ||
      !e ||
      !f ||
      a.x !== 0 ||
      a.y !== 0 ||
      b.x <= 0 ||
      b.y !== 0 ||
      d.x !== b.x ||
      f.x !== 0 ||
      f.y <= 0 ||
      d.y !== f.y - 7 ||
      e.x !== b.x - 8.4 ||
      e.y !== f.y
    )
      return fail("invalid effect source");
    return `<polygon points="${geometry.points.map((point) => `${number(point.x)},${number(point.y)}`).join(" ")}"${filter} data-graphjson-geometry="polygon"/>`;
  }
  return fail("invalid effect source");
}
