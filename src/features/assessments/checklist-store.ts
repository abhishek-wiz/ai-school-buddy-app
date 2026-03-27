import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

import type { DraftBlueprintConfig } from "@/features/assessments/blueprint-store";
import type { DraftQuestionRecord } from "@/features/assessments/question-store";

export type ChecklistStatus = "warning" | "blocked" | "compliant";
export type ChecklistIssue = {
  code: string;
  message: string;
  severity: "warning" | "blocked";
  target_type?: "section" | "question";
  target_id?: string;
};

export type ChecklistRun = {
  tenantId: string;
  draftId: string;
  status: ChecklistStatus;
  issues: ChecklistIssue[];
  summary: { issue_count: number; blocked_count: number; warning_count: number };
  runAt: string;
};

let prismaClient: PrismaClient | null = null;
const testStore = new Map<string, ChecklistRun>();

function key(tenantId: string, draftId: string) {
  return `${tenantId}:${draftId}`;
}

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

export function evaluateChecklist(
  blueprint: DraftBlueprintConfig | null,
  questions: DraftQuestionRecord[],
): Omit<ChecklistRun, "tenantId" | "draftId" | "runAt"> {
  const issues: ChecklistIssue[] = [];
  const firstQuestionId = questions[0]?.id;

  if (!blueprint) {
    issues.push({
      code: "blueprint_missing",
      message: "Blueprint configuration is required before export.",
      severity: "blocked",
      target_type: "section",
    });
  } else if (blueprint.sections.length === 0) {
    issues.push({
      code: "sections_missing",
      message: "At least one blueprint section is required.",
      severity: "blocked",
      target_type: "section",
    });
  }

  if (questions.length === 0) {
    issues.push({
      code: "questions_missing",
      message: "Generate at least one question before checklist can pass.",
      severity: "blocked",
      target_type: "question",
    });
  }

  const totalQuestionMarks = questions.reduce((acc, question) => acc + question.marks, 0);
  if (blueprint && totalQuestionMarks !== blueprint.totalMarks) {
    issues.push({
      code: "marks_mismatch",
      message: "Question marks do not match blueprint total marks.",
      severity: "warning",
      target_type: firstQuestionId ? "question" : "section",
      target_id: firstQuestionId,
    });
  }

  if (blueprint && questions.length > 0) {
    const counts = {
      easy: questions.filter((question) => question.difficulty === "easy").length,
      medium: questions.filter((question) => question.difficulty === "medium").length,
      hard: questions.filter((question) => question.difficulty === "hard").length,
    };
    const total = questions.length;
    const actual = {
      easy: Math.round((counts.easy / total) * 100),
      medium: Math.round((counts.medium / total) * 100),
      hard: Math.round((counts.hard / total) * 100),
    };
    const threshold = 20;
    const mismatch =
      Math.abs(actual.easy - blueprint.difficultyTarget.easy) > threshold ||
      Math.abs(actual.medium - blueprint.difficultyTarget.medium) > threshold ||
      Math.abs(actual.hard - blueprint.difficultyTarget.hard) > threshold;

    if (mismatch) {
      issues.push({
        code: "difficulty_mismatch",
        message: "Difficulty spread does not align with blueprint target mix.",
        severity: "warning",
        target_type: firstQuestionId ? "question" : "section",
        target_id: firstQuestionId,
      });
    }

    if (questions.length < blueprint.sections.length) {
      issues.push({
        code: "pattern_adherence",
        message: "Question structure does not satisfy blueprint section coverage.",
        severity: "warning",
        target_type: "section",
      });
    }
  }

  const blockedCount = issues.filter((issue) => issue.severity === "blocked").length;
  const warningCount = issues.filter((issue) => issue.severity === "warning").length;
  const status: ChecklistStatus =
    blockedCount > 0 ? "blocked" : warningCount > 0 ? "warning" : "compliant";

  return {
    status,
    issues,
    summary: {
      issue_count: issues.length,
      blocked_count: blockedCount,
      warning_count: warningCount,
    },
  };
}

export async function saveChecklistRun(
  tenantId: string,
  draftId: string,
  payload: Omit<ChecklistRun, "tenantId" | "draftId" | "runAt">,
): Promise<ChecklistRun> {
  const runAt = new Date().toISOString();
  const run: ChecklistRun = { tenantId, draftId, runAt, ...payload };
  if (process.env.NODE_ENV === "test") {
    testStore.set(key(tenantId, draftId), run);
    return run;
  }

  const prisma = getPrismaClient();
  await prisma.draftChecklistRun.create({
    data: {
      tenantId,
      draftId,
      status: run.status,
      issues: run.issues,
      summary: run.summary,
      runAt: new Date(runAt),
    },
  });
  return run;
}

export async function getLatestChecklistRun(
  tenantId: string,
  draftId: string,
): Promise<ChecklistRun | null> {
  if (process.env.NODE_ENV === "test") {
    return testStore.get(key(tenantId, draftId)) ?? null;
  }
  const prisma = getPrismaClient();
  const row = await prisma.draftChecklistRun.findFirst({
    where: { tenantId, draftId },
    orderBy: { runAt: "desc" },
  });
  if (!row) {
    return null;
  }
  return {
    tenantId: row.tenantId,
    draftId: row.draftId,
    status: row.status as ChecklistStatus,
    issues: row.issues as ChecklistIssue[],
    summary: row.summary as ChecklistRun["summary"],
    runAt: row.runAt.toISOString(),
  };
}

export async function markChecklistStale(
  tenantId: string,
  draftId: string,
  reason: string,
): Promise<ChecklistRun> {
  return saveChecklistRun(tenantId, draftId, {
    status: "warning",
    issues: [
      {
        code: "checklist_stale",
        message: `Checklist must be rerun after ${reason}.`,
        severity: "warning",
      },
    ],
    summary: {
      issue_count: 1,
      blocked_count: 0,
      warning_count: 1,
    },
  });
}
