import type { UserRole } from "@/lib/auth/types";

const allowedRoles: ReadonlySet<UserRole> = new Set([
  "teacher",
  "coordinator",
  "principal",
  "school_admin",
]);

export type NormalizedTokenClaims = {
  userId: string;
  tenantId: string;
  role: UserRole;
};

export function normalizeTokenClaims(token: {
  sub?: unknown;
  tenantId?: unknown;
  role?: unknown;
}): NormalizedTokenClaims | null {
  if (
    typeof token.sub !== "string" ||
    typeof token.tenantId !== "string" ||
    typeof token.role !== "string"
  ) {
    return null;
  }

  if (!allowedRoles.has(token.role as UserRole)) {
    return null;
  }

  return {
    userId: token.sub,
    tenantId: token.tenantId,
    role: token.role as UserRole,
  };
}
