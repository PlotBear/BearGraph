/** Ephemeral positions from the sole ER emitter; never persisted business data. */
export type ErIdentityLocator =
  | { readonly kind: "er-entity"; readonly entityName: string }
  | { readonly kind: "er-entity-object"; readonly entityName: string }
  | {
      readonly kind: "er-attribute";
      readonly entityName: string;
      readonly index: number;
    }
  | {
      readonly kind: "er-key-constraint";
      readonly entityName: string;
      readonly attributeIndexes: readonly number[];
    }
  | {
      readonly kind: "er-relation";
      readonly index: number;
      readonly sourceName: string;
      readonly targetName: string;
    };
