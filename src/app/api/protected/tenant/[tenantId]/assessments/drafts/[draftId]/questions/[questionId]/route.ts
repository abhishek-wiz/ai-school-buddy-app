import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import { getDraftById } from "@/features/assessments/draft-store";
import { regenerateSingleQuestion } from "@/features/assessments/generation-service";
import { revokeApprovalState } from "@/features/assessments/approval-store";
import { markChecklistStale } from "@/features/assessments/checklist-store";
import {
  getDraftQuestions,
  replaceDraftQuestion,
  updateDraftQuestionPrompt,
} from "@/features/assessments/question-store";

type RouteContext = {
  params: Promise<{
    tenantId: string;
    draftId: string;
    questionId: string;
  }>;
};

export async function PUT(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId, questionId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.create",
    resource: "assessment.draft",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  let body: { prompt?: string };
  try {
    body = (await request.json()) as { prompt?: string };
  } catch {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Malformed JSON body.", {
        operation_state: "error",
      }),
      { status: 400 },
    );
  }
  if (!body.prompt || body.prompt.trim().length === 0) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "prompt is required.", {
        operation_state: "error",
      }),
      { status: 400 },
    );
  }

  const updated = await updateDraftQuestionPrompt(
    tenantId,
    draftId,
    questionId,
    body.prompt.trim(),
  );
  if (!updated) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Question not found for this draft."),
      { status: 404 },
    );
  }

  emitAuthEvent({
    event: "assessments.draft.generate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "question.edit",
    resource: "assessment.draft.question",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });
  await revokeApprovalState(tenantId, draftId);
  await markChecklistStale(tenantId, draftId, "question edits");

  return NextResponse.json(
    successEnvelope(
      {
        question_id: updated.id,
        prompt: updated.prompt,
        sibling_questions_count: (await getDraftQuestions(tenantId, draftId)).length,
      },
      { operation_state: "success" },
    ),
    { status: 200 },
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId, questionId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.create",
    resource: "assessment.draft",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  const currentQuestions = await getDraftQuestions(tenantId, draftId);
  const target = currentQuestions.find((question) => question.id === questionId);
  if (!target) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Question not found for this draft."),
      { status: 404 },
    );
  }

  let updated;
  try {
    const regenerated = await regenerateSingleQuestion(draft, target.prompt);
    updated = await replaceDraftQuestion(
      tenantId,
      draftId,
      questionId,
      {
        prompt: regenerated.prompt,
        marks: regenerated.marks,
        difficulty: regenerated.difficulty,
      },
    );
  } catch {
    emitAuthEvent({
      event: "assessments.draft.generate.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "regenerate_question",
      resource: "assessment.draft.question",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: "regenerate-failed",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to regenerate question.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }
  if (!updated) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to regenerate question.", {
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
    action: "regenerate_question",
    resource: "assessment.draft.question",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
  });
  await revokeApprovalState(tenantId, draftId);
  await markChecklistStale(tenantId, draftId, "question regeneration");

  return NextResponse.json(
    successEnvelope(
      {
        question_id: updated.id,
        prompt: updated.prompt,
        sibling_questions_count: currentQuestions.length,
      },
      { operation_state: "success" },
    ),
    { status: 200 },
  );
}
