import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

export type CreateDraftInput = {
  tenantId: string;
  createdByUserId: string;
  board: string;
  classLevel: string;
  subject: string;
  topic: string;
  status?: string;
};

export type DraftRecord = {
  id: string;
  tenantId: string;
  createdByUserId: string;
  board: string;
  classLevel: string;
  subject: string;
  topic: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

let prismaClient: PrismaClient | null = null;
const testStore = new Map<string, DraftRecord>();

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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateCreateDraftInput(input: {
  board?: unknown;
  class_level?: unknown;
  subject?: unknown;
  topic?: unknown;
}): { ok: true; value: Omit<CreateDraftInput, "tenantId" | "createdByUserId"> } | { ok: false; message: string } {
  if (!isNonEmptyString(input.board)) {
    return { ok: false, message: "board is required." };
  }
  if (!isNonEmptyString(input.class_level)) {
    return { ok: false, message: "class_level is required." };
  }
  if (!isNonEmptyString(input.subject)) {
    return { ok: false, message: "subject is required." };
  }
  if (!isNonEmptyString(input.topic)) {
    return { ok: false, message: "topic is required." };
  }

  return {
    ok: true,
    value: {
      board: input.board.trim(),
      classLevel: input.class_level.trim(),
      subject: input.subject.trim(),
      topic: input.topic.trim(),
    },
  };
}

export async function createDraft(input: CreateDraftInput): Promise<DraftRecord> {
  if (process.env.NODE_ENV === "test") {
    const id = `draft-${testStore.size + 1}`;
    const now = new Date().toISOString();
    const record: DraftRecord = {
      id,
      tenantId: input.tenantId,
      createdByUserId: input.createdByUserId,
      board: input.board,
      classLevel: input.classLevel,
      subject: input.subject,
      topic: input.topic,
      status: input.status ?? "draft",
      createdAt: now,
      updatedAt: now,
    };
    testStore.set(id, record);
    return record;
  }

  const prisma = getPrismaClient();
  const created = await prisma.assessmentDraft.create({
    data: {
      tenantId: input.tenantId,
      createdByUserId: input.createdByUserId,
      board: input.board,
      classLevel: input.classLevel,
      subject: input.subject,
      topic: input.topic,
      status: input.status ?? "draft",
    },
  });

  return {
    id: created.id,
    tenantId: created.tenantId,
    createdByUserId: created.createdByUserId,
    board: created.board,
    classLevel: created.classLevel,
    subject: created.subject,
    topic: created.topic,
    status: created.status,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function updateDraftStatus(
  tenantId: string,
  draftId: string,
  status: string,
): Promise<DraftRecord | null> {
  if (process.env.NODE_ENV === "test") {
    const row = testStore.get(draftId);
    if (!row || row.tenantId !== tenantId) {
      return null;
    }
    const next = { ...row, status, updatedAt: new Date().toISOString() };
    testStore.set(draftId, next);
    return next;
  }

  const prisma = getPrismaClient();
  const existing = await prisma.assessmentDraft.findFirst({
    where: { id: draftId, tenantId },
  });
  if (!existing) {
    return null;
  }
  const updated = await prisma.assessmentDraft.update({
    where: { id: draftId },
    data: { status },
  });
  return {
    id: updated.id,
    tenantId: updated.tenantId,
    createdByUserId: updated.createdByUserId,
    board: updated.board,
    classLevel: updated.classLevel,
    subject: updated.subject,
    topic: updated.topic,
    status: updated.status,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteDraftById(tenantId: string, draftId: string): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    const row = testStore.get(draftId);
    if (row && row.tenantId === tenantId) {
      testStore.delete(draftId);
    }
    return;
  }

  const prisma = getPrismaClient();
  await prisma.assessmentDraft.deleteMany({
    where: { id: draftId, tenantId },
  });
}

export async function listDraftsByTenant(tenantId: string): Promise<DraftRecord[]> {
  if (process.env.NODE_ENV === "test") {
    return [...testStore.values()].filter((draft) => draft.tenantId === tenantId);
  }

  const prisma = getPrismaClient();
  const rows = await prisma.assessmentDraft.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
  });

  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    createdByUserId: row.createdByUserId,
    board: row.board,
    classLevel: row.classLevel,
    subject: row.subject,
    topic: row.topic,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function getDraftById(
  tenantId: string,
  draftId: string,
): Promise<DraftRecord | null> {
  if (process.env.NODE_ENV === "test") {
    const found = testStore.get(draftId);
    if (!found || found.tenantId !== tenantId) {
      return null;
    }
    return found;
  }

  const prisma = getPrismaClient();
  const row = await prisma.assessmentDraft.findFirst({
    where: { id: draftId, tenantId },
  });
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    tenantId: row.tenantId,
    createdByUserId: row.createdByUserId,
    board: row.board,
    classLevel: row.classLevel,
    subject: row.subject,
    topic: row.topic,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
