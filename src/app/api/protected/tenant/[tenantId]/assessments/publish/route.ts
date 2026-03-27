import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { getApprovalState } from "@/features/assessments/approval-store";
import { getLatestChecklistRun } from "@/features/assessments/checklist-store";
import { getDraftById } from "@/features/assessments/draft-store";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import { updateDraftStatus } from "@/features/assessments/draft-store";

type RouteContext = {
  params: Promise<{
    tenantId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenantId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.publish",
    resource: "assessment.publication",
  });

  if (!auth.ok) {
    return auth.response;
  }

  let body: { draft_id?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Malformed JSON body."),
      { status: 400 },
    );
  }

  if (typeof body.draft_id !== "string" || body.draft_id.trim().length === 0) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "draft_id is required for publish."),
      { status: 400 },
    );
  }

  const draftId = body.draft_id.trim();
  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }
  const checklist = await getLatestChecklistRun(tenantId, draftId);
  const approval = await getApprovalState(tenantId, draftId);
  if (checklist?.status !== "compliant" || !approval?.qualityPolicyAck) {
    emitAuthEvent({
      event: "assessments.approval.gate.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "publish.gate.check",
      resource: "assessment.publication",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "approval-or-checklist-missing",
    });
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.permissionDenied,
        "Publish is blocked until checklist is compliant and teacher approval is recorded.",
      ),
      { status: 403 },
    );
  }

  emitAuthEvent({
    event: "assessments.approval.gate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "publish.gate.check",
    resource: "assessment.publication",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
    reason: "gate-passed",
  });

  await updateDraftStatus(tenantId, draftId, "published");

  return NextResponse.json(
    successEnvelope({
      status: "published",
      draftId,
      tenantId: auth.claims.tenantId,
      actorId: auth.claims.userId,
      actorRole: auth.claims.role,
    }),
    { status: 200 },
  );
}
