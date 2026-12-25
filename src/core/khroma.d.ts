declare module "khroma" {
  export function adjust(
    color: string,
    changes: { s: number; l: number },
  ): string;
  export function red(color: string): number;
  export function green(color: string): number;
  export function blue(color: string): number;
}
