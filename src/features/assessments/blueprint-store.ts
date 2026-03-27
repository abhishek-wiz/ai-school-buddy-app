import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

export type BlueprintSection = {
  name: string;
  marks: number;
};

export type DifficultyTarget = {
  easy: number;
  medium: number;
  hard: number;
};

export type DraftBlueprintConfig = {
  tenantId: string;
  draftId: string;
  sections: BlueprintSection[];
  difficultyTarget: DifficultyTarget;
  totalMarks: number;
};

let prismaClient: PrismaClient | null = null;
const testStore = new Map<string, DraftBlueprintConfig>();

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

export function validateBlueprintInput(input: {
  sections?: unknown;
  difficulty_target?: unknown;
}) {
  if (!Array.isArray(input.sections) || input.sections.length === 0) {
    return { ok: false as const, message: "sections must be a non-empty array." };
  }
  const sections: BlueprintSection[] = [];
  for (const section of input.sections) {
    const nameRaw =
      section && typeof section === "object" ? (section as { name?: unknown }).name : undefined;
    const marksRaw =
      section && typeof section === "object" ? (section as { marks?: unknown }).marks : undefined;
    const normalizedName = typeof nameRaw === "string" ? nameRaw.trim() : "";
    const normalizedMarks = typeof marksRaw === "number" ? Math.trunc(marksRaw) : NaN;
    if (
      !section ||
      typeof section !== "object" ||
      normalizedName.length === 0 ||
      Number.isNaN(normalizedMarks) ||
      normalizedMarks <= 0
    ) {
      return { ok: false as const, message: "each section needs a valid name and positive marks." };
    }
    sections.push({
      name: normalizedName,
      marks: normalizedMarks,
    });
  }

  const target = input.difficulty_target;
  if (
    !target ||
    typeof target !== "object" ||
    typeof (target as { easy?: unknown }).easy !== "number" ||
    typeof (target as { medium?: unknown }).medium !== "number" ||
    typeof (target as { hard?: unknown }).hard !== "number"
  ) {
    return { ok: false as const, message: "difficulty_target must include easy/medium/hard numbers." };
  }

  const difficultyTarget: DifficultyTarget = {
    easy: Math.trunc((target as { easy: number }).easy),
    medium: Math.trunc((target as { medium: number }).medium),
    hard: Math.trunc((target as { hard: number }).hard),
  };
  if (
    difficultyTarget.easy < 0 ||
    difficultyTarget.medium < 0 ||
    difficultyTarget.hard < 0 ||
    difficultyTarget.easy > 100 ||
    difficultyTarget.medium > 100 ||
    difficultyTarget.hard > 100
  ) {
    return { ok: false as const, message: "difficulty_target values must be between 0 and 100." };
  }
  const sum = difficultyTarget.easy + difficultyTarget.medium + difficultyTarget.hard;
  if (sum !== 100) {
    return { ok: false as const, message: "difficulty_target percentages must total 100." };
  }

  return {
    ok: true as const,
    value: {
      sections,
      difficultyTarget,
      totalMarks: sections.reduce((acc, section) => acc + section.marks, 0),
    },
  };
}

export async function upsertBlueprintConfig(
  tenantId: string,
  draftId: string,
  input: { sections: BlueprintSection[]; difficultyTarget: DifficultyTarget; totalMarks: number },
): Promise<DraftBlueprintConfig> {
  if (process.env.NODE_ENV === "test") {
    const value: DraftBlueprintConfig = { tenantId, draftId, ...input };
    testStore.set(key(tenantId, draftId), value);
    return value;
  }

  const prisma = getPrismaClient();
  const row = await prisma.draftBlueprintConfig.upsert({
    where: { tenantId_draftId: { tenantId, draftId } },
    create: {
      tenantId,
      draftId,
      sections: input.sections,
      difficultyTarget: input.difficultyTarget,
      totalMarks: input.totalMarks,
    },
    update: {
      sections: input.sections,
      difficultyTarget: input.difficultyTarget,
      totalMarks: input.totalMarks,
    },
  });
  return {
    tenantId: row.tenantId,
    draftId: row.draftId,
    sections: row.sections as BlueprintSection[],
    difficultyTarget: row.difficultyTarget as DifficultyTarget,
    totalMarks: row.totalMarks,
  };
}

export async function getBlueprintConfig(
  tenantId: string,
  draftId: string,
): Promise<DraftBlueprintConfig | null> {
  if (process.env.NODE_ENV === "test") {
    return testStore.get(key(tenantId, draftId)) ?? null;
  }
  const prisma = getPrismaClient();
  const row = await prisma.draftBlueprintConfig.findUnique({
    where: { tenantId_draftId: { tenantId, draftId } },
  });
  if (!row) {
    return null;
  }
  return {
    tenantId: row.tenantId,
    draftId: row.draftId,
    sections: row.sections as BlueprintSection[],
    difficultyTarget: row.difficultyTarget as DifficultyTarget,
    totalMarks: row.totalMarks,
  };
}
