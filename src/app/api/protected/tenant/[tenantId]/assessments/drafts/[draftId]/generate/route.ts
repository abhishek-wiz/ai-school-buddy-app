import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import { getDraftById } from "@/features/assessments/draft-store";
import { generateDraftFromContext } from "@/features/assessments/generation-service";
import { replaceDraftQuestions } from "@/features/assessments/question-store";
import { revokeApprovalState } from "@/features/assessments/approval-store";
import { markChecklistStale } from "@/features/assessments/checklist-store";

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

  const draft = await getDraftById(tenantId, draftId);
  if (!draft) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Draft not found for this tenant."),
      { status: 404 },
    );
  }

  const testControlsEnabled = process.env.NODE_ENV === "test";
  const forceFailure =
    testControlsEnabled && request.nextUrl.searchParams.get("force_failure") === "1";
  const forceTimeout =
    testControlsEnabled && request.nextUrl.searchParams.get("force_timeout") === "1";
  const timeoutMs = 3000;

  emitAuthEvent({
    event: "assessments.draft.generate.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "assessment.generate.start",
    resource: "assessment.draft",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
    reason: "loading",
  });

  try {
      const generated = await Promise.race([
        generateDraftFromContext(draft, { forceFailure, forceTimeout }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("generation-timeout")), timeoutMs),
        ),
      ]);
    emitAuthEvent({
      event: "assessments.draft.generate.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "assessment.generate.complete",
      resource: "assessment.draft",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "success",
      reason: "success",
    });
    await revokeApprovalState(tenantId, draft.id);
    await markChecklistStale(tenantId, draft.id, "question generation");
    return NextResponse.json(
      successEnvelope(
        {
          generation_status: generated.status,
          draft_id: draft.id,
          tenant_id: draft.tenantId,
          questions: await replaceDraftQuestions(tenantId, draft.id, generated.questions),
        },
        { operation_state: "success" },
      ),
      { status: 200 },
    );
  } catch (error) {
    const isTimeout = error instanceof Error && error.message === "generation-timeout";
    emitAuthEvent({
      event: "assessments.draft.generate.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "assessment.generate.complete",
      resource: "assessment.draft",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: isTimeout ? "timeout" : "error",
    });
    return NextResponse.json(
      errorEnvelope(
        isTimeout ? AUTH_ERROR_CODES.generationTimeout : AUTH_ERROR_CODES.internalError,
        isTimeout
          ? "Draft generation timed out. Please retry."
          : "Draft generation failed. Please retry the operation.",
        { operation_state: "error" },
      ),
      { status: isTimeout ? 504 : 503 },
    );
  }
}
