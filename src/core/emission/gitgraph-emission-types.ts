/** Invocation-only causal ordinals, tied to the sole emitted source hash. */
export type GitgraphIdentityLocator =
  | { readonly kind: "gitgraph-diagram" }
  | { readonly kind: "gitgraph-branch"; readonly index: number }
  | { readonly kind: "gitgraph-commit"; readonly index: number }
  | { readonly kind: "gitgraph-merge"; readonly index: number }
  | { readonly kind: "gitgraph-id"; readonly index: number }
  | {
      readonly kind: "gitgraph-tag";
      readonly index: number;
      readonly tagIndex: number;
    }
  | {
      readonly kind: "gitgraph-checkout";
      readonly branchIndex: number;
      readonly occurrence: number;
      readonly commandOrder: number;
    }
  | { readonly kind: "gitgraph-options" }
  | { readonly kind: "gitgraph-highlight"; readonly index: number };
