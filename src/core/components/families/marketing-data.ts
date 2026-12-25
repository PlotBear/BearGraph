// Persistence compatibility only. Match the bounds used by marketingPrimitives;
// do not offer these shapes or their internal fields in the Flow palette.
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const text = (value: unknown) =>
  typeof value === "string" && value.length <= 2048;

const color = (value: unknown) =>
  typeof value === "string" &&
  value.length <= 128 &&
  /^(#[0-9a-f]{3,8}|[a-z]+|(?:rgb|rgba|var)\([a-z0-9.,% ()-]+\))$/i.test(value);

const dimension = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= 8;

function items(value: unknown, limit: number) {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every(
      (item) =>
        record(item) &&
        text(item.label) &&
        Object.keys(item).every(
          (key) => key === "label" || (key === "color" && color(item.color)),
        ),
    )
  );
}

export function validMarketingData(shape: unknown, data: unknown): boolean {
  if (!record(data)) return false;
  const fields = Object.keys(data);
  if (shape === "marketing-mix")
    return fields.every((key) =>
      key === "segments"
        ? items(data.segments, 12)
        : key === "centerLabel" && text(data.centerLabel),
    );
  if (shape === "product-lifecycle")
    return fields.every((key) =>
      key === "stages"
        ? items(data.stages, 8)
        : key === "curveColor"
          ? color(data.curveColor)
          : (key === "xLabel" || key === "yLabel") && text(data[key]),
    );
  if (shape !== "matrix") return false;
  const { rows = 3, columns = 2 } = data;
  if (!dimension(rows) || !dimension(columns)) return false;
  return fields.every((key) => {
    if (key === "rows" || key === "columns") return true;
    if (key === "threeDimensional") return typeof data[key] === "boolean";
    if (key === "cells") return items(data.cells, rows * columns);
    if (key !== "rowLabels" && key !== "columnLabels") return false;
    const labels = data[key];
    return (
      Array.isArray(labels) &&
      labels.length <= (key === "rowLabels" ? rows : columns) &&
      labels.every(text)
    );
  });
}
