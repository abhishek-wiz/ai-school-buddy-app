import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

import {
  AUTH_ERROR_CODES,
  errorEnvelope,
  type ApiError,
} from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { canRolePerform, type RbacAction, type RbacResource } from "@/lib/auth/rbac-policy";
import { normalizeTokenClaims } from "@/lib/auth/token-claims";
import type { UserRole } from "@/lib/auth/types";
import { ensureTenantMatch } from "@/lib/tenant/tenant-context";

type AuthSuccess = {
  ok: true;
  claims: {
    userId: string;
    tenantId: string;
    role: UserRole;
  };
};

type AuthFailure = {
  ok: false;
  response: NextResponse<ApiError>;
};

export async function requireApiAuth(
  request: NextRequest,
  expectedTenantId?: string,
): Promise<AuthSuccess | AuthFailure> {
  const token = await getToken({
    req: request,
    secret: getAuthSecret(),
  });
  const requestId = request.headers.get("x-request-id") ?? undefined;
  const claims = normalizeTokenClaims({
    sub: token?.sub,
    tenantId: token?.tenantId,
    role: token?.role,
  });

  if (!claims) {
    emitAuthEvent({
      event: "auth.route.protected-denied.v1",
      occurredAt: new Date().toISOString(),
      outcome: "denied",
      requestId,
      reason: "missing-or-expired-session",
    });

    return {
      ok: false,
      response: NextResponse.json(
        errorEnvelope(
          AUTH_ERROR_CODES.unauthenticated,
          "You must sign in before accessing this resource.",
        ),
        { status: 401 },
      ),
    };
  }

  if (expectedTenantId && !ensureTenantMatch(expectedTenantId, claims.tenantId)) {
    emitAuthEvent({
      event: "auth.route.protected-denied.v1",
      occurredAt: new Date().toISOString(),
      tenantId: claims.tenantId,
      actorId: claims.userId,
      requestId,
      role: claims.role,
      action: "tenant.scope.check",
      resource: expectedTenantId,
      outcome: "denied",
      reason: "tenant-mismatch",
    });

    return {
      ok: false,
      response: NextResponse.json(
        errorEnvelope(
          AUTH_ERROR_CODES.tenantForbidden,
          "You are not allowed to access this tenant resource.",
        ),
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    claims: {
      userId: claims.userId,
      tenantId: claims.tenantId,
      role: claims.role,
    },
  };
}

export async function requireApiAuthorization(
  request: NextRequest,
  input: {
    expectedTenantId: string;
    action: RbacAction;
    resource: RbacResource;
  },
): Promise<AuthSuccess | AuthFailure> {
  const auth = await requireApiAuth(request, input.expectedTenantId);
  if (!auth.ok) {
    return auth;
  }

  const allowed = canRolePerform({
    role: auth.claims.role,
    action: input.action,
    resource: input.resource,
  });

  if (!allowed) {
    const requestId = request.headers.get("x-request-id") ?? undefined;
    emitAuthEvent({
      event: "auth.policy.decision.v1",
      occurredAt: new Date().toISOString(),
      tenantId: auth.claims.tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: input.action,
      resource: input.resource,
      requestId,
      outcome: "denied",
      reason: "rbac-permission-denied",
    });

    return {
      ok: false,
      response: NextResponse.json(
        errorEnvelope(
          AUTH_ERROR_CODES.permissionDenied,
          "You do not have permission to perform this action.",
        ),
        { status: 403 },
      ),
    };
  }

  emitAuthEvent({
    event: "auth.policy.decision.v1",
    occurredAt: new Date().toISOString(),
    tenantId: auth.claims.tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: input.action,
    resource: input.resource,
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });

  return auth;
}
