import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

export type ApprovalState = {
  tenantId: string;
  draftId: string;
  qualityPolicyAck: boolean;
  approvedByUserId?: string;
  approvedAt?: string;
};

let prismaClient: PrismaClient | null = null;
const testStore = new Map<string, ApprovalState>();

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

export async function upsertApprovalState(
  tenantId: string,
  draftId: string,
  input: { qualityPolicyAck: boolean; approvedByUserId?: string },
): Promise<ApprovalState> {
  const now = new Date().toISOString();
  const value: ApprovalState = {
    tenantId,
    draftId,
    qualityPolicyAck: input.qualityPolicyAck,
    approvedByUserId: input.approvedByUserId,
    approvedAt: input.qualityPolicyAck ? now : undefined,
  };
  if (process.env.NODE_ENV === "test") {
    testStore.set(key(tenantId, draftId), value);
    return value;
  }

  const prisma = getPrismaClient();
  const row = await prisma.draftApprovalGate.upsert({
    where: { tenantId_draftId: { tenantId, draftId } },
    create: {
      tenantId,
      draftId,
      qualityPolicyAck: input.qualityPolicyAck,
      approvedByUserId: input.approvedByUserId,
      approvedAt: input.qualityPolicyAck ? new Date(now) : null,
    },
    update: {
      qualityPolicyAck: input.qualityPolicyAck,
      approvedByUserId: input.approvedByUserId,
      approvedAt: input.qualityPolicyAck ? new Date(now) : null,
    },
  });
  return {
    tenantId: row.tenantId,
    draftId: row.draftId,
    qualityPolicyAck: row.qualityPolicyAck,
    approvedByUserId: row.approvedByUserId ?? undefined,
    approvedAt: row.approvedAt?.toISOString(),
  };
}

export async function getApprovalState(
  tenantId: string,
  draftId: string,
): Promise<ApprovalState | null> {
  if (process.env.NODE_ENV === "test") {
    return testStore.get(key(tenantId, draftId)) ?? null;
  }
  const prisma = getPrismaClient();
  const row = await prisma.draftApprovalGate.findUnique({
    where: { tenantId_draftId: { tenantId, draftId } },
  });
  if (!row) {
    return null;
  }
  return {
    tenantId: row.tenantId,
    draftId: row.draftId,
    qualityPolicyAck: row.qualityPolicyAck,
    approvedByUserId: row.approvedByUserId ?? undefined,
    approvedAt: row.approvedAt?.toISOString(),
  };
}

export async function revokeApprovalState(
  tenantId: string,
  draftId: string,
): Promise<ApprovalState> {
  return upsertApprovalState(tenantId, draftId, {
    qualityPolicyAck: false,
    approvedByUserId: undefined,
  });
}
