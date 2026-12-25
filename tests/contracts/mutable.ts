// Only detached fixtures should be mutated to construct invalid inputs.
export type Mutable<T, Depth extends unknown[] = []> = Depth["length"] extends 6
  ? T
  : { -readonly [P in keyof T]: Mutable<T[P], [...Depth, unknown]> };
export function mutableCopy<T>(input: T): Mutable<T> {
  return structuredClone(input) as Mutable<T>;
}
