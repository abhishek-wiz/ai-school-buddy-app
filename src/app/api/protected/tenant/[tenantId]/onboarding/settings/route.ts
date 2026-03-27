import { NextRequest, NextResponse } from "next/server";

import { AUTH_ERROR_CODES, errorEnvelope, successEnvelope } from "@/lib/auth/api-envelope";
import { emitAuthEvent } from "@/lib/auth/auth-events";
import { requireApiAuthorization } from "@/lib/auth/require-api-auth";
import {
  getOnboardingSettingsForTenant,
  isInitializedTenant,
  upsertOnboardingSettingsForTenant,
  validateOnboardingSettingsInput,
} from "@/features/tenant-admin/onboarding-settings-store";

type RouteContext = {
  params: Promise<{
    tenantId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { tenantId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "onboarding.read",
    resource: "onboarding.settings",
  });
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const settings = await getOnboardingSettingsForTenant(tenantId);
    return NextResponse.json(
      successEnvelope({
        tenant_id: settings.tenantId,
        board_curriculum: settings.boardCurriculum,
        grade_bands: settings.gradeBands,
        subject_defaults: settings.subjectDefaults,
        pilot_departments: settings.pilotDepartments,
        rollout_state: settings.rolloutState,
        updated_at: settings.updatedAt,
      }),
      { status: 200 },
    );
  } catch {
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.internalError,
        "Unable to load onboarding settings for this tenant.",
      ),
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const { tenantId } = await context.params;
  const auth = await requireApiAuthorization(request, {
    expectedTenantId: tenantId,
    action: "onboarding.write",
    resource: "onboarding.settings",
  });
  if (!auth.ok) {
    return auth.response;
  }

  if (!isInitializedTenant(tenantId)) {
    emitAuthEvent({
      event: "onboarding.settings.update.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "onboarding.write",
      resource: "onboarding.settings",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "tenant-not-initialized",
    });
    return NextResponse.json(
      errorEnvelope(
        AUTH_ERROR_CODES.invalidRequest,
        "Tenant is not initialized for onboarding setup.",
      ),
      { status: 400 },
    );
  }

  let body: {
    board_curriculum?: unknown;
    grade_bands?: unknown;
    subject_defaults?: unknown;
    pilot_departments?: unknown;
    rollout_state?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    emitAuthEvent({
      event: "onboarding.settings.update.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "onboarding.write",
      resource: "onboarding.settings",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "invalid-json",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Malformed JSON body."),
      { status: 400 },
    );
  }
  const validation = validateOnboardingSettingsInput({
    boardCurriculum: body.board_curriculum,
    gradeBands: body.grade_bands,
    subjectDefaults: body.subject_defaults,
    pilotDepartments: body.pilot_departments,
    rolloutState: body.rollout_state,
  });

  if (!validation.ok) {
    emitAuthEvent({
      event: "onboarding.settings.update.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "onboarding.write",
      resource: "onboarding.settings",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "denied",
      reason: "validation-failed",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.invalidRequest, "Invalid onboarding settings input.", {
        field_error: validation.message,
      }),
      { status: 400 },
    );
  }

  let previous;
  let next;
  try {
    const result = await upsertOnboardingSettingsForTenant(tenantId, validation.value);
    previous = result.previous;
    next = result.next;
  } catch {
    emitAuthEvent({
      event: "onboarding.settings.update.v1",
      occurredAt: new Date().toISOString(),
      tenantId,
      actorId: auth.claims.userId,
      role: auth.claims.role,
      action: "onboarding.write",
      resource: "onboarding.settings",
      requestId: request.headers.get("x-request-id") ?? undefined,
      outcome: "failure",
      reason: "storage-write-failed",
    });
    return NextResponse.json(
      errorEnvelope(AUTH_ERROR_CODES.internalError, "Unable to persist onboarding settings."),
      { status: 500 },
    );
  }
  emitAuthEvent({
    event: "onboarding.settings.update.v1",
    occurredAt: new Date().toISOString(),
    tenantId: tenantId,
    actorId: auth.claims.userId,
    role: auth.claims.role,
    action: "onboarding.write",
    resource: "onboarding.settings",
    requestId: request.headers.get("x-request-id") ?? undefined,
    outcome: "success",
    reason: JSON.stringify({
      before: {
        board_curriculum: previous.boardCurriculum,
        grade_bands_count: previous.gradeBands.length,
        subject_defaults_count: previous.subjectDefaults.length,
        pilot_departments_count: previous.pilotDepartments.length,
        rollout_state: previous.rolloutState,
      },
      after: {
        board_curriculum: next.boardCurriculum,
        grade_bands_count: next.gradeBands.length,
        subject_defaults_count: next.subjectDefaults.length,
        pilot_departments_count: next.pilotDepartments.length,
        rollout_state: next.rolloutState,
      },
    }),
  });

  return NextResponse.json(
    successEnvelope({
      tenant_id: next.tenantId,
      board_curriculum: next.boardCurriculum,
      grade_bands: next.gradeBands,
      subject_defaults: next.subjectDefaults,
      pilot_departments: next.pilotDepartments,
      rollout_state: next.rolloutState,
      updated_at: next.updatedAt,
    }),
    { status: 200 },
  );
}
