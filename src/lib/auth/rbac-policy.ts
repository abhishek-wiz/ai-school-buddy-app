import type { UserRole } from "@/lib/auth/types";

export type RbacAction =
  | "assessment.read"
  | "profile.read"
  | "assessment.create"
  | "assessment.publish"
  | "onboarding.read"
  | "onboarding.write"
  | "tenant.settings.manage"
  | "audit.read";

export type RbacResource =
  | "tenant.profile"
  | "assessment.draft"
  | "assessment.publication"
  | "onboarding.settings"
  | "tenant.settings"
  | "audit.logs";

export type PolicyDecisionInput = {
  role: UserRole;
  action: RbacAction;
  resource: RbacResource;
};

type PolicyMatrix = Record<UserRole, Set<string>>;

const policyMatrix: PolicyMatrix = {
  teacher: new Set([
    "profile.read:tenant.profile",
    "assessment.read:assessment.draft",
    "assessment.create:assessment.draft",
    "assessment.publish:assessment.publication",
  ]),
  coordinator: new Set([
    "profile.read:tenant.profile",
    "assessment.read:assessment.draft",
    "assessment.create:assessment.draft",
    "assessment.publish:assessment.publication",
  ]),
  principal: new Set([
    "profile.read:tenant.profile",
    "assessment.read:assessment.draft",
    "assessment.publish:assessment.publication",
    "audit.read:audit.logs",
  ]),
  school_admin: new Set([
    "profile.read:tenant.profile",
    "assessment.read:assessment.draft",
    "assessment.create:assessment.draft",
    "assessment.publish:assessment.publication",
    "onboarding.read:onboarding.settings",
    "onboarding.write:onboarding.settings",
    "tenant.settings.manage:tenant.settings",
    "audit.read:audit.logs",
  ]),
};

export function canRolePerform(input: PolicyDecisionInput): boolean {
  const matrix = policyMatrix[input.role];
  if (!matrix) {
    return false;
  }

  const key = `${input.action}:${input.resource}`;
  return matrix.has(key);
}
