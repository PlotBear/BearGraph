export type JourneyIdentityLocator =
  | { readonly kind: "journey-diagram" }
  | { readonly kind: "journey-section"; readonly index: number }
  | { readonly kind: "journey-actor"; readonly index: number }
  | { readonly kind: "journey-task"; readonly index: number }
  | { readonly kind: "journey-score"; readonly index: number };
