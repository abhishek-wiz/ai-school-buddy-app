import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { requireApiAuth } from "@/lib/auth/require-api-auth";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("requireApiAuth", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("returns unauthenticated response when token is missing", async () => {
    getTokenMock.mockResolvedValue(null);
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-a/me");

    const result = await requireApiAuth(request, "school-a");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      expect(await result.response.json()).toMatchObject({
        error: { code: "unauthenticated" },
      });
    }
  });

  test("returns tenant forbidden when tenant mismatch occurs", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-b/me");

    const result = await requireApiAuth(request, "school-b");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
      expect(await result.response.json()).toMatchObject({
        error: { code: "tenant_forbidden" },
      });
    }
  });

  test("returns claims for authenticated matching tenant", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-a/me");

    const result = await requireApiAuth(request, "school-a");

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.claims).toEqual({
        userId: "teacher-1",
        tenantId: "school-a",
        role: "teacher",
      });
    }
  });

  test("rejects non-string token claims", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: { bad: "claim" },
      role: "teacher",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-a/me");

    const result = await requireApiAuth(request, "school-a");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(401);
      expect(await result.response.json()).toMatchObject({
        error: { code: "unauthenticated" },
      });
    }
  });
});
