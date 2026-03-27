import type { SessionClaims } from "@/lib/auth/types";

export type TenantContext = {
  tenantId: string;
};

export function resolveTenantContext(
  claims: SessionClaims | null | undefined,
): TenantContext | null {
  if (!claims?.tenantId) {
    return null;
  }

  return { tenantId: claims.tenantId };
}

export function ensureTenantMatch(
  requiredTenantId: string | null | undefined,
  sessionTenantId: string | null | undefined,
): boolean {
  if (!requiredTenantId || !sessionTenantId) {
    return false;
  }
  return requiredTenantId === sessionTenantId;
}
