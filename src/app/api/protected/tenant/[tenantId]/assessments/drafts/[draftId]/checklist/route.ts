import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import { getBlueprintConfig } from "@/features/assessments/blueprint-store";
import {
  evaluateChecklist,
  getLatestChecklistRun,
  saveChecklistRun,
} from "@/features/assessments/checklist-store";
import { getDraftById } from "@/features/assessments/draft-store";
import { getDraftQuestions } from "@/features/assessments/question-store";

type RouteContext = { params: Promise<{ tenantId: string; draftId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { tenantId, draftId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "assessment.read",
    resource: "assessment.draft",
  });
  if (!auth.ok) return auth.response;

  const run = await getLatestChecklistRun(tenantId, draftId);
  return NextResponse.json(successEnvelope({ draft_id: draftId, checklist: run }), { status: 200 });
}

export async function POST(request: NextRequest, context: RouteContext) {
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

  const testControlsEnabled = process.env.NODE_ENV === "test";
  const forceTimeout =
    testControlsEnabled && request.nextUrl.searchParams.get("force_timeout") === "1";
  const timeoutMs = 3000;
  let run:
    | Awaited<ReturnType<typeof saveChecklistRun>>
    | undefined;
  let evaluated:
    | ReturnType<typeof evaluateChecklist>
    | undefined;
  try {
    await Promise.race([
      (async () => {
        if (forceTimeout) {
          await new Promise(() => {
            // Intentional unresolved promise to exercise timeout path in tests.
          });
        }
        const blueprint = await getBlueprintConfig(tenantId, draftId);
        const questions = await getDraftQuestions(tenantId, draftId);
        evaluated = evaluateChecklist(blueprint, questions);
        run = await saveChecklistRun(tenantId, draftId, evaluated);
      })(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("checklist-timeout")), timeoutMs),
      ),
    ]);
  } catch (error) {
    const isTimeout = error instanceof Error && error.message === "checklist-timeout";
    emitAuthEvent({
      event: "assessments.checklist.run.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "checklist.run",
      resource: "assessment.checklist",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: isTimeout ? "timeout" : "checklist-run-failed",
    });
    return NextResponse.json(
      errorEnvelope(
        isTimeout ? AUTH_ERROR_CODES.checklistTimeout : AUTH_ERROR_CODES.internalError,
        isTimeout ? "Checklist run timed out. Please retry." : "Checklist run failed. Please retry.",
        { operation_state: "error" },
      ),
      { status: isTimeout ? 504 : 500 },
    );
  }

  if (!run || !evaluated) {
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Checklist run failed. Please retry.", {
        operation_state: "error",
      }),
      { status: 500 },
    );
  }

  emitAuthEvent({
    event: "assessments.checklist.run.v1",
    occurredAt: new Date().toISOString(),
    tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "checklist.run",
    resource: "assessment.checklist",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: evaluated.status === "blocked" ? "denied" : "success",
    reason: evaluated.status,
  });

  return NextResponse.json(
    successEnvelope({ draft_id: draftId, checklist: run }, { operation_state: "success" }),
    { status: 200 },
  );
}
