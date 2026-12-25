export interface ArchitectureNumericTextRequest {
  text: string;
  fontFamily: string;
  fontSizePx: number;
  fontWeight: number;
  dominantBaseline: "alphabetic" | "middle";
}

export interface ArchitectureNumericTextMetrics {
  advance: number;
  left: number;
  right: number;
  ascent: number;
  descent: number;
  baselineOffset: number;
}
