type Row = Readonly<Record<string, unknown>>;

/** Decimal source token for the pinned official NUM grammar. Expand exponents
 * rather than rejecting valid large integers or emitting unsupported e syntax. */
export function sequenceNumberToken(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw Error("SEQUENCE_AUTONUMBER_NUMBER_INVALID");
  const source = String(value);
  const [mantissa, exponent] = source.toLowerCase().split("e");
  let token = source;
  if (exponent !== undefined) {
    const [whole, fraction = ""] = mantissa!.split(".");
    const digits = whole! + fraction,
      point = whole!.length + Number(exponent);
    token =
      point <= 0
        ? `0.${"0".repeat(-point)}${digits}`
        : point >= digits.length
          ? digits + "0".repeat(point - digits.length)
          : `${digits.slice(0, point)}.${digits.slice(point)}`;
  }
  if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(token))
    throw Error("SEQUENCE_AUTONUMBER_NUMBER_INVALID");
  return token;
}

/** Only official representable control semantics; no derived index is stored. */
export function validateSequenceAutonumber(
  rows: readonly Row[],
  issue: (pointer: string, code: string, message: string) => void,
): void {
  rows.forEach((row, index) => {
    if (row.type !== "autonumber") return;
    const invalid = (field: string, message: string) =>
      issue(
        `/objects/${index}/${field}`,
        "SEQUENCE_AUTONUMBER_INVALID",
        message,
      );
    if (typeof row.visible !== "boolean")
      invalid("visible", "Autonumber visibility must be boolean.");
    for (const field of ["start", "step"])
      if (row[field] !== undefined) {
        try {
          sequenceNumberToken(row[field]);
        } catch {
          invalid(
            field,
            "Official autonumber numbers are finite nonnegative decimals with at most two fractional digits.",
          );
        }
      }
    if (row.step !== undefined && row.start === undefined)
      invalid("step", "A step requires a start value in the official grammar.");
    if (
      row.visible === false &&
      (row.start !== undefined || row.step !== undefined)
    )
      invalid("visible", "Autonumber off cannot contain a start or step.");
  });
}
