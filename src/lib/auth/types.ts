export type UserRole = "teacher" | "coordinator" | "principal" | "school_admin";

export type SessionClaims = {
  userId: string;
  tenantId: string;
  role: UserRole;
};

export type SafeAuthEventName =
  | "auth.session.sign-in.success.v1"
  | "auth.session.sign-in.failure.v1"
  | "auth.session.sign-out.success.v1"
  | "auth.route.protected-denied.v1"
  | "auth.policy.decision.v1"
  | "onboarding.settings.update.v1"
  | "assessments.draft.create.v1"
  | "assessments.draft.generate.v1"
  | "assessments.blueprint.update.v1"
  | "assessments.checklist.run.v1"
  | "assessments.approval.gate.v1";
