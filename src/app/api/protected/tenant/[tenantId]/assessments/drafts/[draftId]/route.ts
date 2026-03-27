import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { createDraft, deleteDraftById, getDraftById } from "@/features/assessments/draft-store";
import { getDraftQuestions, replaceDraftQuestions } from "@/features/assessments/question-store";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";

type RouteContext = {
  params: Promise<{
    tenantId: string;
    draftId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.read",
    resource: "assessment.draft",
  });
  if (!auth.ok) {
    return auth.response;
  }

  let draft;
  try {
    draft = await getDraftById(tenantId, draftId);
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to load draft right now.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  let questions;
  try {
    questions = await getDraftQuestions(tenantId, draftId);
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to load draft questions.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }
  emitAuthEvent({
    event: "assessments.draft.generate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "draft.resume",
    resource: "assessment.draft",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });
  return NextResponse.json(
    successEnvelope({
      draft: {
        draft_id: draft.id,
        tenant_id: draft.tenantId,
        board: draft.board,
        class_level: draft.classLevel,
        subject: draft.subject,
        topic: draft.topic,
        status: draft.status,
      },
      questions,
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
  if (!auth.ok) {
    return auth.response;
  }

  const action = request.nextUrl.searchParams.get("action");
  if (action !== "duplicate") {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Unsupported action."),
      { status: 400 },
    );
  }

  let source;
  try {
    source = await getDraftById(tenantId, draftId);
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to load source draft.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }
  if (!source) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  let duplicate;
  try {
    duplicate = await createDraft({
      tenantId,
      createdByUserId: auth.claims.userId,
      board: source.board,
      classLevel: source.classLevel,
      subject: source.subject,
      topic: source.topic,
      status: "draft",
    });
    const sourceQuestions = await getDraftQuestions(tenantId, source.id);
    await replaceDraftQuestions(
      tenantId,
      duplicate.id,
      sourceQuestions.map((question) => ({
        prompt: question.prompt,
        marks: question.marks,
        difficulty: question.difficulty as "easy" | "medium",
      })),
    );
  } catch {
    if (duplicate) {
      await deleteDraftById(tenantId, duplicate.id);
    }
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to duplicate this draft.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }

  emitAuthEvent({
    event: "assessments.draft.generate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "draft.duplicate",
    resource: "assessment.draft",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });

  return NextResponse.json(
    successEnvelope(
      {
        source_draft_id: source.id,
        duplicated_draft_id: duplicate.id,
      },
      { operation_state: "success" },
    ),
    { status: 201 },
  );
}
