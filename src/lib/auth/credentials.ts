import { createHash, timingSafeEqual } from "node:crypto";

import type { SessionClaims, UserRole } from "@/lib/auth/types";

type DemoUserRecord = {
  id: string;
  email: string;
  tenantId: string;
  role: UserRole;
  passwordHashSha256: string;
};

const defaultDemoUsers: DemoUserRecord[] = [
  {
    id: "teacher-1",
    email: "teacher@school-a.test",
    tenantId: "school-a",
    role: "teacher",
    passwordHashSha256: sha256Hex("password123"),
  },
  {
    id: "coordinator-1",
    email: "coordinator@school-b.test",
    tenantId: "school-b",
    role: "coordinator",
    passwordHashSha256: sha256Hex("password123"),
  },
  {
    id: "principal-1",
    email: "principal@school-a.test",
    tenantId: "school-a",
    role: "principal",
    passwordHashSha256: sha256Hex("password123"),
  },
  {
    id: "school-admin-1",
    email: "admin@school-a.test",
    tenantId: "school-a",
    role: "school_admin",
    passwordHashSha256: sha256Hex("password123"),
  },
];

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function safeCompareHex(expectedHex: string, rawValue: string): boolean {
  try {
    const expectedBuffer = Buffer.from(expectedHex, "hex");
    const candidateBuffer = Buffer.from(sha256Hex(rawValue), "hex");
    return timingSafeEqual(expectedBuffer, candidateBuffer);
  } catch {
    return false;
  }
}

function loadDemoUsers(): DemoUserRecord[] {
  const envValue = process.env.AUTH_DEMO_USERS_JSON;
  const isDevelopment = process.env.NODE_ENV === "development";

  if (!envValue) {
    return isDevelopment ? defaultDemoUsers : [];
  }

  try {
    const parsed = JSON.parse(envValue) as DemoUserRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return isDevelopment ? defaultDemoUsers : [];
    }
    return parsed;
  } catch {
    return isDevelopment ? defaultDemoUsers : [];
  }
}

export function authorizeCredentials(
  email: string,
  password: string,
): SessionClaims | null {
  const normalizedEmail = email.trim().toLowerCase();
  const user = loadDemoUsers().find(
    (candidate) => candidate.email.toLowerCase() === normalizedEmail,
  );

  if (!user) {
    return null;
  }

  if (!safeCompareHex(user.passwordHashSha256, password)) {
    return null;
  }

  return {
    userId: user.id,
    tenantId: user.tenantId,
    role: user.role,
  };
}
