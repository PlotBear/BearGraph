export type RequirementIdentityLocator =
  | {
      readonly kind: "requirement-node";
      readonly name: string;
      readonly element: boolean;
    }
  | {
      readonly kind: "requirement-edge";
      readonly index: number;
      readonly sourceName: string;
      readonly targetName: string;
      readonly relation: string;
    };
