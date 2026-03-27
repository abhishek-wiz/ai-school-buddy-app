import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

import { AUTH_ERROR_CODES, errorEnvelope } from "@/lib/auth/api-envelope";
import { buildNextPathWithSearch } from "@/lib/auth/auth-redirect";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { isRoleAllowedForPath } from "@/lib/auth/rbac-route-rules";
import { normalizeTokenClaims } from "@/lib/auth/token-claims";

function isProtectedPath(pathname: string): boolean {
  return pathname.startsWith("/app") || pathname.startsWith("/api/protected");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: getAuthSecret(),
  });

  const claims = normalizeTokenClaims({
    sub: token?.sub,
    tenantId: token?.tenantId,
    role: token?.role,
  });

  if (!claims) {
    emitAuthEvent({
      event: "auth.route.protected-denied.v1",
      occurredAt: new Date().toISOString(),
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "unauthenticated-protected-path",
    });

    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        errorEnvelope(
          AUTH_ERROR_CODES.unauthenticated,
          "You must sign in before accessing this endpoint.",
        ),
        { status: 401 },
      );
    }

    const signInUrl = new URL("/sign-in", request.url);
    signInUrl.searchParams.set("reason", "session-required");
    signInUrl.searchParams.set(
      "next",
      buildNextPathWithSearch(request.nextUrl.pathname, request.nextUrl.search),
    );
    return NextResponse.redirect(signInUrl);
  }

  if (!isRoleAllowedForPath(pathname, claims.role)) {
    emitAuthEvent({
      event: "auth.policy.decision.v1",
      occurredAt: new Date().toISOString(),
      tenantId: claims.tenantId,
      actorId: claims.userId,
      role: claims.role,
      action: "route.access",
      resource: pathname,
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "rbac-route-denied",
    });

    const deniedUrl = new URL("/app/access-denied", request.url);
    deniedUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(deniedUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/api/protected/:path*"],
};
