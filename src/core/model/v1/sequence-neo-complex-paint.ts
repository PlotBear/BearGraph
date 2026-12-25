import { type VectorPart } from "./vector-geometry.js";

export type SequenceNeoCssShadow = "opaque" | "half" | "none";

export const SEQUENCE_NEO_CSS_SHADOW = Object.freeze({
  opaque: "drop-shadow(1px 2px 2px rgba(185,185,185,1))",
  half: "drop-shadow(1px 2px 2px rgba(185,185,185,0.5))",
});

export function sequenceNeoShadowRole(
  role: string,
): SequenceNeoCssShadow | undefined {
  const match =
    /^(?:note\.body|(?:loop|alt)\.badge)\.neo-css-shadow\.(opaque|half)$/.exec(
      role,
    );
  return match?.[1] as "opaque" | "half" | undefined;
}

export function sequenceNeoComplexPart(part: VectorPart): boolean {
  return (
    /^(?:note\.body|(?:loop|alt)\.badge)\.neo-(?:source|css-shadow\.(?:opaque|half))$/.test(
      part.role,
    ) ||
    (part.geometry.kind === "group" &&
      part.geometry.children.some(sequenceNeoComplexPart))
  );
}
