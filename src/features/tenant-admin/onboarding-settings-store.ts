import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

export type OnboardingSettings = {
  tenantId: string;
  boardCurriculum: string;
  gradeBands: string[];
  subjectDefaults: string[];
  pilotDepartments: string[];
  rolloutState: "draft" | "active";
  updatedAt: string;
};

type OnboardingSettingsInput = {
  boardCurriculum?: unknown;
  gradeBands?: unknown;
  subjectDefaults?: unknown;
  pilotDepartments?: unknown;
  rolloutState?: unknown;
};

const testModeStore = new Map<string, OnboardingSettings>();
let prismaClient: PrismaClient | null = null;

function getPrismaClient(): PrismaClient {
  if (prismaClient) {
    return prismaClient;
  }

  const connectionString =
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@localhost:5432/ai_school_buddy";
  const adapter = new PrismaPg(new Pool({ connectionString }));
  prismaClient = new PrismaClient({ adapter });
  return prismaClient;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function normalizeStringArray(values: string[]): string[] {
  return values.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function validateOnboardingSettingsInput(
  input: OnboardingSettingsInput,
): { ok: true; value: Omit<OnboardingSettings, "tenantId" | "updatedAt"> } | { ok: false; message: string } {
  if (typeof input.boardCurriculum !== "string" || input.boardCurriculum.trim().length === 0) {
    return { ok: false, message: "board_curriculum is required." };
  }

  if (!isStringArray(input.gradeBands) || normalizeStringArray(input.gradeBands).length === 0) {
    return { ok: false, message: "grade_bands must be a non-empty string array." };
  }

  if (
    !isStringArray(input.subjectDefaults) ||
    normalizeStringArray(input.subjectDefaults).length === 0
  ) {
    return { ok: false, message: "subject_defaults must be a non-empty string array." };
  }

  if (!isStringArray(input.pilotDepartments)) {
    return { ok: false, message: "pilot_departments must be a string array." };
  }

  if (input.rolloutState !== "draft" && input.rolloutState !== "active") {
    return { ok: false, message: "rollout_state must be either draft or active." };
  }

  return {
    ok: true,
    value: {
      boardCurriculum: input.boardCurriculum,
      gradeBands: normalizeStringArray(input.gradeBands),
      subjectDefaults: normalizeStringArray(input.subjectDefaults),
      pilotDepartments: normalizeStringArray(input.pilotDepartments),
      rolloutState: input.rolloutState,
    },
  };
}

function buildDefaultSettings(tenantId: string): OnboardingSettings {
  return {
    tenantId,
    boardCurriculum: "CBSE",
    gradeBands: ["6-8"],
    subjectDefaults: ["Mathematics", "Science"],
    pilotDepartments: [],
    rolloutState: "draft",
    updatedAt: new Date().toISOString(),
  };
}

export async function getOnboardingSettingsForTenant(
  tenantId: string,
): Promise<OnboardingSettings> {
  if (process.env.NODE_ENV === "test") {
    return testModeStore.get(tenantId) ?? buildDefaultSettings(tenantId);
  }

  try {
    const prisma = getPrismaClient();
    const existing = await prisma.tenantOnboardingSettings.findUnique({
      where: { tenantId },
    });
    if (!existing) {
      return buildDefaultSettings(tenantId);
    }
    return {
      tenantId: existing.tenantId,
      boardCurriculum: existing.boardCurriculum,
      gradeBands: existing.gradeBands,
      subjectDefaults: existing.subjectDefaults,
      pilotDepartments: existing.pilotDepartments,
      rolloutState: existing.rolloutState as "draft" | "active",
      updatedAt: existing.updatedAt.toISOString(),
    };
  } catch (error) {
    throw new Error(`Failed to read onboarding settings: ${String(error)}`);
  }
}

export async function upsertOnboardingSettingsForTenant(
  tenantId: string,
  input: Omit<OnboardingSettings, "tenantId" | "updatedAt">,
): Promise<{ previous: OnboardingSettings; next: OnboardingSettings }> {
  const previous = await getOnboardingSettingsForTenant(tenantId);
  const next: OnboardingSettings = {
    tenantId,
    ...input,
    updatedAt: new Date().toISOString(),
  };

  if (process.env.NODE_ENV === "test") {
    testModeStore.set(tenantId, next);
    return { previous, next };
  }

  try {
    const prisma = getPrismaClient();
    await prisma.tenantOnboardingSettings.upsert({
      where: { tenantId },
      create: {
        tenantId,
        boardCurriculum: next.boardCurriculum,
        gradeBands: next.gradeBands,
        subjectDefaults: next.subjectDefaults,
        pilotDepartments: next.pilotDepartments,
        rolloutState: next.rolloutState,
      },
      update: {
        boardCurriculum: next.boardCurriculum,
        gradeBands: next.gradeBands,
        subjectDefaults: next.subjectDefaults,
        pilotDepartments: next.pilotDepartments,
        rolloutState: next.rolloutState,
      },
    });
  } catch (error) {
    throw new Error(`Failed to write onboarding settings: ${String(error)}`);
  }
  return { previous, next };
}

export function isInitializedTenant(tenantId: string): boolean {
  const configured = process.env.INITIALIZED_TENANT_IDS;
  if (!configured) {
    return true;
  }

  const initializedTenantIds = configured
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return initializedTenantIds.includes(tenantId);
}
