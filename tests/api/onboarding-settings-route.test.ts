import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  GET,
  PUT,
} from "@/app/api/protected/tenant/[tenantId]/onboarding/settings/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("onboarding settings route", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
    vi.unstubAllEnvs();
  });

  test("allows school admin read/write in tenant scope", async () => {
    getTokenMock.mockResolvedValue({
      sub: "school-admin-1",
      tenantId: "school-a",
      role: "school_admin",
    });

    const putRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
      {
        method: "PUT",
        body: JSON.stringify({
          board_curriculum: "CBSE",
          grade_bands: ["6-8", "9-10"],
          subject_defaults: ["Mathematics", "Science"],
          pilot_departments: ["Science"],
          rollout_state: "active",
        }),
      },
    );

    const putResponse = await PUT(putRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    expect(putResponse.status).toBe(200);

    const getRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
    );
    const getResponse = await GET(getRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    expect(getResponse.status).toBe(200);
  });

  test("denies non-admin with standardized permission code", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const putRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
      {
        method: "PUT",
        body: JSON.stringify({
          board_curriculum: "CBSE",
          grade_bands: ["6-8"],
          subject_defaults: ["Mathematics"],
          pilot_departments: [],
          rollout_state: "draft",
        }),
      },
    );

    const response = await PUT(putRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "PERMISSION_DENIED" },
    });
  });

  test("denies non-admin read access", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const getRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
    );

    const response = await GET(getRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "PERMISSION_DENIED" },
    });
  });

  test("blocks cross-tenant write attempt", async () => {
    getTokenMock.mockResolvedValue({
      sub: "school-admin-1",
      tenantId: "school-a",
      role: "school_admin",
    });

    const putRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-b/onboarding/settings",
      {
        method: "PUT",
        body: JSON.stringify({
          board_curriculum: "CBSE",
          grade_bands: ["6-8"],
          subject_defaults: ["Mathematics"],
          pilot_departments: [],
          rollout_state: "draft",
        }),
      },
    );

    const response = await PUT(putRequest, {
      params: Promise.resolve({ tenantId: "school-b" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "tenant_forbidden" },
    });
  });

  test("returns standardized error for malformed json body", async () => {
    getTokenMock.mockResolvedValue({
      sub: "school-admin-1",
      tenantId: "school-a",
      role: "school_admin",
    });

    const badJsonRequest = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
      {
        method: "PUT",
        body: "{bad-json",
      },
    );

    const response = await PUT(badJsonRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });

  test("rejects onboarding writes for non-initialized tenant", async () => {
    vi.stubEnv("INITIALIZED_TENANT_IDS", "school-a,school-b");
    getTokenMock.mockResolvedValue({
      sub: "school-admin-1",
      tenantId: "school-x",
      role: "school_admin",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-x/onboarding/settings",
      {
        method: "PUT",
        body: JSON.stringify({
          board_curriculum: "CBSE",
          grade_bands: ["6-8"],
          subject_defaults: ["Mathematics"],
          pilot_departments: [],
          rollout_state: "draft",
        }),
      },
    );

    const response = await PUT(request, {
      params: Promise.resolve({ tenantId: "school-x" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });
});
