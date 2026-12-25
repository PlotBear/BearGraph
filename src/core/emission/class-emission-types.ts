/** Invocation-only handles into the exact pinned Class parse of emitted source. */
export type ClassIdentityLocator =
  | {
      readonly kind: "class-node";
      readonly nodeKind: "class" | "namespace" | "interface" | "note";
      readonly id: string;
      readonly parentId: string | null;
      readonly ordinal?: number;
      readonly ownerId?: string;
    }
  | { readonly kind: "class-object"; readonly classId: string }
  | {
      readonly kind: "class-member";
      readonly classId: string;
      readonly collection: "members" | "methods" | "annotations";
      readonly index: number;
    }
  | {
      readonly kind: "class-relation";
      readonly index: number;
      readonly sourceId: string;
      readonly targetId: string;
    }
  | {
      readonly kind: "class-note-edge";
      readonly noteIndex: number;
      readonly sourceId: string;
      readonly targetId: string;
    };
