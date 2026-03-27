import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

import type { GeneratedQuestion } from "@/features/assessments/generation-service";

export type DraftQuestionRecord = {
  id: string;
  draftId: string;
  tenantId: string;
  prompt: string;
  marks: number;
  difficulty: string;
  position: number;
};

let prismaClient: PrismaClient | null = null;
const testQuestionsByDraft = new Map<string, DraftQuestionRecord[]>();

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

export async function replaceDraftQuestions(
  tenantId: string,
  draftId: string,
  questions: GeneratedQuestion[],
): Promise<DraftQuestionRecord[]> {
  if (process.env.NODE_ENV === "test") {
    const records = questions.map((question, index) => ({
      id: `q-${draftId}-${index + 1}`,
      draftId,
      tenantId,
      prompt: question.prompt,
      marks: question.marks,
      difficulty: question.difficulty,
      position: index + 1,
    }));
    testQuestionsByDraft.set(draftId, records);
    return records;
  }

  const prisma = getPrismaClient();
  await prisma.draftQuestion.deleteMany({ where: { draftId, tenantId } });
  const created = await Promise.all(
    questions.map((question, index) =>
      prisma.draftQuestion.create({
        data: {
          draftId,
          tenantId,
          prompt: question.prompt,
          marks: question.marks,
          difficulty: question.difficulty,
          position: index + 1,
        },
      }),
    ),
  );

  return created.map((row) => ({
    id: row.id,
    draftId: row.draftId,
    tenantId: row.tenantId,
    prompt: row.prompt,
    marks: row.marks,
    difficulty: row.difficulty,
    position: row.position,
  }));
}

export async function getDraftQuestions(
  tenantId: string,
  draftId: string,
): Promise<DraftQuestionRecord[]> {
  if (process.env.NODE_ENV === "test") {
    return testQuestionsByDraft.get(draftId) ?? [];
  }

  const prisma = getPrismaClient();
  const rows = await prisma.draftQuestion.findMany({
    where: { tenantId, draftId },
    orderBy: { position: "asc" },
  });
  return rows.map((row) => ({
    id: row.id,
    draftId: row.draftId,
    tenantId: row.tenantId,
    prompt: row.prompt,
    marks: row.marks,
    difficulty: row.difficulty,
    position: row.position,
  }));
}

export async function updateDraftQuestionPrompt(
  tenantId: string,
  draftId: string,
  questionId: string,
  prompt: string,
): Promise<DraftQuestionRecord | null> {
  if (process.env.NODE_ENV === "test") {
    const current = testQuestionsByDraft.get(draftId) ?? [];
    const idx = current.findIndex((question) => question.id === questionId);
    if (idx < 0 || current[idx].tenantId !== tenantId) {
      return null;
    }
    current[idx] = { ...current[idx], prompt };
    testQuestionsByDraft.set(draftId, current);
    return current[idx];
  }

  const prisma = getPrismaClient();
  const existing = await prisma.draftQuestion.findFirst({
    where: { id: questionId, tenantId, draftId },
  });
  if (!existing) {
    return null;
  }

  const updated = await prisma.draftQuestion.update({
    where: { id: questionId },
    data: { prompt },
  });
  return {
    id: updated.id,
    draftId: updated.draftId,
    tenantId: updated.tenantId,
    prompt: updated.prompt,
    marks: updated.marks,
    difficulty: updated.difficulty,
    position: updated.position,
  };
}

export async function replaceDraftQuestion(
  tenantId: string,
  draftId: string,
  questionId: string,
  next: { prompt: string; marks: number; difficulty: string },
): Promise<DraftQuestionRecord | null> {
  if (process.env.NODE_ENV === "test") {
    const current = testQuestionsByDraft.get(draftId) ?? [];
    const idx = current.findIndex((question) => question.id === questionId);
    if (idx < 0 || current[idx].tenantId !== tenantId) {
      return null;
    }
    current[idx] = {
      ...current[idx],
      prompt: next.prompt,
      marks: next.marks,
      difficulty: next.difficulty,
    };
    testQuestionsByDraft.set(draftId, current);
    return current[idx];
  }

  const prisma = getPrismaClient();
  const existing = await prisma.draftQuestion.findFirst({
    where: { id: questionId, tenantId, draftId },
  });
  if (!existing) {
    return null;
  }
  const updated = await prisma.draftQuestion.update({
    where: { id: questionId },
    data: {
      prompt: next.prompt,
      marks: next.marks,
      difficulty: next.difficulty,
    },
  });
  return {
    id: updated.id,
    draftId: updated.draftId,
    tenantId: updated.tenantId,
    prompt: updated.prompt,
    marks: updated.marks,
    difficulty: updated.difficulty,
    position: updated.position,
  };
}
