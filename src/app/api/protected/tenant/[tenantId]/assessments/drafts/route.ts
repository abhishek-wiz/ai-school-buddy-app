import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import {
  createDraft,
  listDraftsByTenant,
  validateCreateDraftInput,
} from "@/features/assessments/draft-store";

type RouteContext = {
  params: Promise<{
    tenantId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenantId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.create",
    resource: "assessment.draft",
  });
  if (!auth.ok) {
    return auth.response;
  }

  let body: {
    board?: unknown;
    class_level?: unknown;
    subject?: unknown;
    topic?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    emitAuthEvent({
      event: "assessments.draft.create.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "assessment.create",
      resource: "assessment.draft",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: "invalid-json",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Malformed JSON body."),
      { status: 400 },
    );
  }

  const validation = validateCreateDraftInput(body);
  if (!validation.ok) {
    emitAuthEvent({
      event: "assessments.draft.create.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "assessment.create",
      resource: "assessment.draft",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: "validation-failed",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Invalid draft input.", {
        field_error: validation.message,
      }),
      { status: 400 },
    );
  }

  let draft;
  try {
    draft = await createDraft({
      tenantId,
      createdByUserId: auth.claims.userId,
      ...validation.value,
    });
  } catch {
    emitAuthEvent({
      event: "assessments.draft.create.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "assessment.create",
      resource: "assessment.draft",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: "persistence-failed",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to create draft right now."),
      { status: 500 },
    );
  }

  emitAuthEvent({
    event: "assessments.draft.create.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "assessment.create",
    resource: "assessment.draft",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });

  return NextResponse.json(
    successEnvelope({
      draft_id: draft.id,
      tenant_id: draft.tenantId,
      board: draft.board,
      class_level: draft.classLevel,
      subject: draft.subject,
      topic: draft.topic,
      status: draft.status,
      created_at: draft.createdAt,
      updated_at: draft.updatedAt,
    }),
    { status: 201 },
  );
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { tenantId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.read",
    resource: "assessment.draft",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const drafts = await listDraftsByTenant(tenantId);
  return NextResponse.json(
    successEnvelope(
      drafts.map((draft) => ({
        draft_id: draft.id,
        tenant_id: draft.tenantId,
        board: draft.board,
        class_level: draft.classLevel,
        subject: draft.subject,
        topic: draft.topic,
        status: draft.status,
        created_at: draft.createdAt,
        updated_at: draft.updatedAt,
      })),
    ),
    { status: 200 },
  );
}
