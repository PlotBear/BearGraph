export type NFamilyIdentityLocator =
  | {
      readonly kind: "n-family-node";
      readonly id: string;
      readonly isGroup: boolean;
    }
  | {
      readonly kind: "n-family-edge";
      readonly index: number;
      readonly sourceId: string;
      readonly targetId: string;
    };
