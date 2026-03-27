import { NextRequest, NextResponse } from "next/server";

import { successEnvelope } from "@/lib/auth/api-envelope";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";

type RouteContext = {
  params: Promise<{
    tenantId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { tenantId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "profile.read",
    resource: "tenant.profile",
  });
  if (!auth.ok) {
    return auth.response;
  }

  return NextResponse.json(
    successEnvelope({
      userId: auth.claims.userId,
      tenantId: auth.claims.tenantId,
      role: auth.claims.role,
    }),
    { status: 200 },
  );
}
