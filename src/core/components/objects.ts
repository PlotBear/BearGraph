import { type SemanticObjectRef } from "./types.js";

export class DuplicateSemanticObjectError extends Error {
  readonly code = "DUPLICATE_OBJECT_ID" as const;
  readonly objectId: string;

  constructor(objectId: string) {
    super(`Semantic object id "${objectId}" is duplicated.`);
    this.name = "DuplicateSemanticObjectError";
    this.objectId = objectId;
  }
}

type SemanticObjectIdentity = Pick<SemanticObjectRef, "objectId">;

/** Reports duplicate object identities in first-seen order, or throws the first duplicate. */
export function assertObjectUnique(
  objects: readonly SemanticObjectIdentity[],
  report?: (duplicate: SemanticObjectRef) => void,
): void {
  const seen = new Set<string>();
  const reported = new Set<string>();
  for (const object of objects) {
    if (!seen.has(object.objectId)) {
      seen.add(object.objectId);
      continue;
    }
    if (reported.has(object.objectId)) continue;
    reported.add(object.objectId);
    if (report) {
      report(object as SemanticObjectRef);
    } else {
      throw new DuplicateSemanticObjectError(object.objectId);
    }
  }
}
