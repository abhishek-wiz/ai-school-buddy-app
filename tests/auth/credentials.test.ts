import { afterEach, describe, expect, test, vi } from "vitest";

import { authorizeCredentials } from "@/lib/auth/credentials";

describe("authorizeCredentials", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("rejects default demo credentials outside development mode", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_DEMO_USERS_JSON", "");

    const claims = authorizeCredentials("teacher@school-a.test", "password123");

    expect(claims).toBeNull();
  });

  test("returns session claims for valid demo user credentials", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_DEMO_USERS_JSON", "");
    const claims = authorizeCredentials("teacher@school-a.test", "password123");

    expect(claims).not.toBeNull();
    expect(claims).toMatchObject({
      userId: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
  });

  test("returns null for invalid credentials", () => {
    const claims = authorizeCredentials("teacher@school-a.test", "wrong-password");

    expect(claims).toBeNull();
  });
});
