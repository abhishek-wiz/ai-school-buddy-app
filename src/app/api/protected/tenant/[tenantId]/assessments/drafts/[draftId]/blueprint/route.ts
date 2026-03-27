import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import {
  getBlueprintConfig,
  upsertBlueprintConfig,
  validateBlueprintInput,
} from "@/features/assessments/blueprint-store";
import { revokeApprovalState } from "@/features/assessments/approval-store";
import { markChecklistStale } from "@/features/assessments/checklist-store";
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

  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  const config = await getBlueprintConfig(tenantId, draftId);
  return NextResponse.json(successEnvelope({ draft_id: draftId, config }), { status: 200 });
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.create",
    resource: "assessment.draft",
  });
  if (!auth.ok) return auth.response;

  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  let body: { sections?: unknown; difficulty_target?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Malformed JSON body."),
      { status: 400 },
    );
  }

  const validation = validateBlueprintInput(body);
  if (!validation.ok) {
    emitAuthEvent({
      event: "assessments.blueprint.update.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "blueprint.update",
      resource: "assessment.blueprint",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: "validation-failed",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Invalid blueprint input.", {
        field_error: validation.message,
      }),
      { status: 400 },
    );
  }

  const config = await upsertBlueprintConfig(tenantId, draftId, validation.value);
  await revokeApprovalState(tenantId, draftId);
  await markChecklistStale(tenantId, draftId, "blueprint updates");
  emitAuthEvent({
    event: "assessments.blueprint.update.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "blueprint.update",
    resource: "assessment.blueprint",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });
  return NextResponse.json(successEnvelope({ draft_id: draftId, config }), { status: 200 });
}
