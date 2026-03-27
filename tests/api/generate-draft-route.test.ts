import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { POST as createDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/route";
import { POST as generatePost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/generate/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("POST /generate first draft", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("returns structured generated questions on success", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const createRequest = new NextRequest(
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
    const created = await createDraftPost(createRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    const generateRequest = new NextRequest(
      `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
      { method: "POST" },
    );
    const response = await generatePost(generateRequest, {
      params: Promise.resolve({ tenantId: "school-a", draftId }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      data: { generation_status: "success", tenant_id: "school-a" },
      meta: { operation_state: "success" },
    });
  });

  test("returns recoverable standardized error on generation failure", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const createRequest = new NextRequest(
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
    const created = await createDraftPost(createRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    const generateRequest = new NextRequest(
      `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate?force_failure=1`,
      { method: "POST" },
    );
    const response = await generatePost(generateRequest, {
      params: Promise.resolve({ tenantId: "school-a", draftId }),
    });
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload).toMatchObject({
      error: { code: "INTERNAL_ERROR", details: { operation_state: "error" } },
    });
  });

  test("returns timeout-specific recoverable error", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const createRequest = new NextRequest(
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
    const created = await createDraftPost(createRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    const generateRequest = new NextRequest(
      `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate?force_timeout=1`,
      { method: "POST" },
    );
    const response = await generatePost(generateRequest, {
      params: Promise.resolve({ tenantId: "school-a", draftId }),
    });
    const payload = await response.json();

    expect(response.status).toBe(504);
    expect(payload).toMatchObject({
      error: { code: "GENERATION_TIMEOUT", details: { operation_state: "error" } },
    });
  });

  test("blocks cross-tenant generation attempts", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const createRequest = new NextRequest(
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
    const created = await createDraftPost(createRequest, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    const generateRequest = new NextRequest(
      `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/generate`,
      { method: "POST" },
    );
    const response = await generatePost(generateRequest, {
      params: Promise.resolve({ tenantId: "school-b", draftId }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "tenant_forbidden" },
    });
  });
});
