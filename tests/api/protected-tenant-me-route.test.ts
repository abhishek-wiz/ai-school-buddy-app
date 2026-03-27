import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { GET } from "@/app/api/protected/tenant/[tenantId]/me/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("GET /api/protected/tenant/:tenantId/me", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("returns success envelope for matching tenant", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-a/me");

    const response = await GET(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({
      data: {
        userId: "teacher-1",
        tenantId: "school-a",
        role: "teacher",
      },
      meta: {},
    });
  });

  test("denies cross-tenant request with stable error code", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-b/me");

    const response = await GET(request, {
      params: Promise.resolve({ tenantId: "school-b" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: {
        code: "tenant_forbidden",
      },
    });
  });
});
