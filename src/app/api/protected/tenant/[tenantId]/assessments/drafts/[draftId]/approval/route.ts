import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import { getApprovalState, upsertApprovalState } from "@/features/assessments/approval-store";
import { getLatestChecklistRun } from "@/features/assessments/checklist-store";
import { getDraftById } from "@/features/assessments/draft-store";

type RouteContext = { params: Promise<{ tenantId: string; draftId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.read",
    resource: "assessment.draft",
  });
  if (!auth.ok) return auth.response;

  if (auth.claims.role !== "teacher") {
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.permissionDenied,
        "Only a teacher can submit final approval for this draft.",
      ),
      { status: 403 },
    );
  }

  const approval = await getApprovalState(tenantId, draftId);
  const checklist = await getLatestChecklistRun(tenantId, draftId);
  const gatePassed = Boolean(approval?.qualityPolicyAck) && checklist?.status === "compliant";

  return NextResponse.json(
    successEnvelope({
      draft_id: draftId,
      approval,
      checklist_status: checklist?.status ?? null,
      export_gate: gatePassed ? "passed" : "blocked",
    }),
    { status: 200 },
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.create",
    resource: "assessment.draft",
  });
  if (!auth.ok) return auth.response;

  if (auth.claims.role !== "teacher") {
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.permissionDenied,
        "Only a teacher can submit final approval for this draft.",
      ),
      { status: 403 },
    );
  }

  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  let body: { quality_policy_ack?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Malformed JSON body."),
      { status: 400 },
    );
  }

  if (body.quality_policy_ack !== true) {
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.invalidRequest,
        "Quality guarantee acknowledgment is required for approval.",
      ),
      { status: 400 },
    );
  }

  const checklist = await getLatestChecklistRun(tenantId, draftId);
  if (!checklist || checklist.status !== "compliant") {
    emitAuthEvent({
      event: "assessments.approval.gate.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "approval.submit",
      resource: "assessment.approval",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "checklist-not-compliant",
    });
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.permissionDenied,
        "Checklist must be compliant before approval and export.",
      ),
      { status: 403 },
    );
  }

  const approval = await upsertApprovalState(tenantId, draftId, {
    qualityPolicyAck: true,
    approvedByUserId: auth.claims.userId,
  });
  emitAuthEvent({
    event: "assessments.approval.gate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "approval.submit",
    resource: "assessment.approval",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });
  return NextResponse.json(successEnvelope({ draft_id: draftId, approval }), { status: 200 });
}
