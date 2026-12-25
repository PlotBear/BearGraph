/** The four official ER endpoint cardinalities, shared by import, projection and emission. */
export type ErEndpointCardinality =
  "one" | "zero-or-one" | "one-or-many" | "zero-or-many";

export interface ErEndpointCardinalityPair {
  readonly source: ErEndpointCardinality;
  readonly target: ErEndpointCardinality;
  readonly sourceToken: string;
  readonly targetToken: string;
}

const ER_ENDPOINT_TOKENS: Readonly<
  Record<ErEndpointCardinality, readonly [string, string]>
> = Object.freeze({
  one: Object.freeze(["||", "||"] as const),
  "zero-or-one": Object.freeze(["|o", "o|"] as const),
  "one-or-many": Object.freeze(["}|", "|{"] as const),
  "zero-or-many": Object.freeze(["}o", "o{"] as const),
});

export function isErEndpointCardinality(
  value: unknown,
): value is ErEndpointCardinality {
  return typeof value === "string" && Object.hasOwn(ER_ENDPOINT_TOKENS, value);
}

export function erEndpointCardinalityPair(
  source: ErEndpointCardinality,
  target: ErEndpointCardinality,
): ErEndpointCardinalityPair {
  return Object.freeze({
    source,
    target,
    sourceToken: ER_ENDPOINT_TOKENS[source][0],
    targetToken: ER_ENDPOINT_TOKENS[target][1],
  });
}

/** Historical endpoint `many` emitted o{ / }o. Never infer its lost minimum. */
function storedEndpoint(value: unknown): ErEndpointCardinality | undefined {
  if (isErEndpointCardinality(value)) return value;
  if (value === "many") return "zero-or-many";
  if (value === "zeroOrOne") return "zero-or-one";
  return undefined;
}

/**
 * Explicit endpoints own semantics. Old combined labels retain their previous
 * graph-model meaning (`many` = one-or-many); old endpoint `many` retains its
 * previous emitter meaning (zero-or-many). Unknown or incomplete values fail
 * closed instead of being silently converted to exactly one.
 */
export function erCardinalityPairFromData(
  data: Readonly<Record<string, unknown>>,
): ErEndpointCardinalityPair | undefined {
  if (
    data.sourceCardinality !== undefined ||
    data.targetCardinality !== undefined
  ) {
    const source = storedEndpoint(data.sourceCardinality),
      target = storedEndpoint(data.targetCardinality);
    return source === undefined || target === undefined
      ? undefined
      : erEndpointCardinalityPair(source, target);
  }
  if (data.cardinality === undefined) return undefined;
  if (typeof data.cardinality !== "string") return undefined;
  const parts = data.cardinality.split("-to-");
  if (parts.length !== 2) return undefined;
  const combinedEndpoint = (value: string | undefined) =>
    value === "many"
      ? "one-or-many"
      : isErEndpointCardinality(value)
        ? value
        : undefined;
  const source = combinedEndpoint(parts[0]),
    target = combinedEndpoint(parts[1]);
  return source === undefined || target === undefined
    ? undefined
    : erEndpointCardinalityPair(source, target);
}
