/** SVG endpoint arcs: radius correction, rotation and extrema within the sweep. */
export function includeArcSweep(
  from: { readonly x: number; readonly y: number } | null,
  command: Record<string, unknown>,
  include: (x: unknown, y: unknown) => void,
): void {
  const rx = typeof command.rx === "number" ? Math.abs(command.rx) : NaN;
  const ry = typeof command.ry === "number" ? Math.abs(command.ry) : NaN;
  const toX = typeof command.x === "number" ? command.x : NaN;
  const toY = typeof command.y === "number" ? command.y : NaN;
  if (from === null) return;
  if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx === 0 || ry === 0)
    return;
  if (!Number.isFinite(toX) || !Number.isFinite(toY)) return;
  const rotation = typeof command.rotation === "number" ? command.rotation : 0;
  const phi = (rotation * Math.PI) / 180,
    cos = Math.cos(phi),
    sin = Math.sin(phi);
  const halfX = (from.x - toX) / 2,
    halfY = (from.y - toY) / 2;
  const x1p = cos * halfX + sin * halfY;
  const y1p = -sin * halfX + cos * halfY;
  // F.6.6 半径过小时等比放大，避免 num/den 出负数。
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  const erx = lambda > 1 ? rx * Math.sqrt(lambda) : rx;
  const ery = lambda > 1 ? ry * Math.sqrt(lambda) : ry;
  // F.6.5.2 由 largeArc/sweep 的组合决定圆心在弦的哪一侧。
  const num =
    erx * erx * ery * ery - erx * erx * y1p * y1p - ery * ery * x1p * x1p;
  const den = erx * erx * y1p * y1p + ery * ery * x1p * x1p;
  if (den === 0 || !Number.isFinite(num)) return;
  const coef =
    (command.largeArc === command.sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, num / den));
  const cxp = coef * ((erx * y1p) / ery),
    cyp = coef * (-(ery * x1p) / erx);
  const centerX = cos * cxp - sin * cyp + (from.x + toX) / 2;
  const centerY = sin * cxp + cos * cyp + (from.y + toY) / 2;
  const TWO_PI = Math.PI * 2;
  const normalize = (value: number): number =>
    ((value % TWO_PI) + TWO_PI) % TWO_PI;
  // F.6.4：角度在归一化椭圆平面里度量。
  const angleOf = (x: number, y: number): number =>
    Math.atan2(
      (-sin * (x - centerX) + cos * (y - centerY)) / ery,
      (cos * (x - centerX) + sin * (y - centerY)) / erx,
    );
  const start = angleOf(from.x, from.y);
  const end = angleOf(toX, toY);
  let sweepAngle = normalize(end - start);
  if (!command.sweep && sweepAngle > 0) sweepAngle -= TWO_PI;
  if (command.sweep && sweepAngle < 0) sweepAngle += TWO_PI;
  const sweepAbs = Math.abs(sweepAngle);
  const inSweep = (candidate: number): boolean => {
    const delta = normalize(candidate - start);
    // 正向弧（sweep=1）看 delta <= sweepAbs；反向弧看 TWO_PI - delta <= sweepAbs。
    return command.sweep
      ? delta <= sweepAbs + 1e-10
      : normalize(start - candidate) <= sweepAbs + 1e-10;
  };
  const xExtreme = Math.atan2(-ery * sin, erx * cos),
    yExtreme = Math.atan2(ery * cos, erx * sin);
  for (const quadrant of [
    xExtreme,
    xExtreme + Math.PI,
    yExtreme,
    yExtreme + Math.PI,
  ]) {
    if (!inSweep(quadrant)) continue;
    include(
      centerX + cos * Math.cos(quadrant) * erx - sin * Math.sin(quadrant) * ery,
      centerY + sin * Math.cos(quadrant) * erx + cos * Math.sin(quadrant) * ery,
    );
  }
}
