import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import { updateDraftStatus } from "@/features/assessments/draft-store";

type RouteContext = {
  params: Promise<{
    tenantId: string;
    draftId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.create",
    resource: "assessment.draft",
  });
  if (!auth.ok) {
    return auth.response;
  }

  let saved;
  try {
    saved = await updateDraftStatus(tenantId, draftId, "saved");
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to save draft right now.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }
  if (!saved) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  emitAuthEvent({
    event: "assessments.draft.generate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "draft.save",
    resource: "assessment.draft",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });

  return NextResponse.json(
    successEnvelope(
      {
        draft_id: saved.id,
        tenant_id: saved.tenantId,
        status: saved.status,
      },
      { operation_state: "success" },
    ),
    { status: 200 },
  );
}
