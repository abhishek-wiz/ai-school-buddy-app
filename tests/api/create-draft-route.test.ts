import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { GET, POST } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("POST /api/protected/tenant/:tenantId/assessments/drafts", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("creates tenant-scoped draft for authenticated teacher", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/assessments/drafts",
      {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
          topic: "Light",
        }),
      },
    );

    const response = await POST(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(payload).toMatchObject({
      data: {
        tenant_id: "school-a",
        status: "draft",
      },
    });
  });

  test("returns validation error for incomplete input", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/assessments/drafts",
      {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
        }),
      },
    );

    const response = await POST(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });

  test("blocks cross-tenant create attempt", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-b/assessments/drafts",
      {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
          topic: "Light",
        }),
      },
    );

    const response = await POST(request, {
      params: Promise.resolve({ tenantId: "school-b" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "tenant_forbidden" },
    });
  });

  test("lists tenant drafts for authorized read action", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const postRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/assessments/drafts",
      {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
          topic: "Light",
        }),
      },
    );
    await POST(postRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });

    const getRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/assessments/drafts",
    );
    const response = await GET(getRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    expect(response.status).toBe(200);
  });

  test("emits validation errors for malformed json input", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/assessments/drafts",
      {
        method: "POST",
        body: "{bad-json",
      },
    );
    const response = await POST(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });
});
