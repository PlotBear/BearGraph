export type ValidationSeverity = "error";

export interface ValidationIssue {
  readonly code: string;
  readonly severity: ValidationSeverity;
  readonly message: string;
  readonly jsonPointer: string;
  readonly componentId?: string;
  readonly objectId?: string;
  readonly connectionId?: string;
}

export class GraphJsonValidationError extends Error {
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(issues[0]?.message ?? "GraphJson validation failed");
    this.name = "GraphJsonValidationError";
    this.issues = issues;
  }
}
