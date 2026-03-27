import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { POST as approvalPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/approval/route";
import { PUT as blueprintPut } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/blueprint/route";
import { POST as checklistPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/checklist/route";
import { POST as createDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/route";
import { POST as generateDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/generate/route";
import { POST } from "@/app/api/protected/tenant/[tenantId]/assessments/publish/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("POST /api/protected/tenant/:tenantId/assessments/publish", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("allows coordinator for matching tenant", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-b",
      role: "teacher",
    });
    const created = await createDraftPost(
      new NextRequest("http://localhost:3000/api/protected/tenant/school-b/assessments/drafts", {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
          topic: "Laws of motion",
        }),
      }),
      { params: Promise.resolve({ tenantId: "school-b" }) },
    );
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    await blueprintPut(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/blueprint`,
        {
          method: "PUT",
          body: JSON.stringify({
            sections: [{ name: "A", marks: 7 }],
            difficulty_target: { easy: 40, medium: 40, hard: 20 },
          }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-b", draftId }) },
    );
    await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-b", draftId }) },
    );
    await checklistPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/checklist`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-b", draftId }) },
    );
    await approvalPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/approval`,
        { method: "POST", body: JSON.stringify({ quality_policy_ack: true }) },
      ),
      { params: Promise.resolve({ tenantId: "school-b", draftId }) },
    );

    getTokenMock.mockResolvedValue({
      sub: "coordinator-1",
      tenantId: "school-b",
      role: "coordinator",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-b/assessments/publish",
      { method: "POST", body: JSON.stringify({ draft_id: draftId }) },
    );

    const response = await POST(request, {
      params: Promise.resolve({ tenantId: "school-b" }),
    });

    expect(response.status).toBe(200);
  });

  test("blocks teacher publish when gate prerequisites are missing", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const created = await createDraftPost(
      new NextRequest("http://localhost:3000/api/protected/tenant/school-a/assessments/drafts", {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
          topic: "Light",
        }),
      }),
      { params: Promise.resolve({ tenantId: "school-a" }) },
    );
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/assessments/publish",
      { method: "POST", body: JSON.stringify({ draft_id: draftId }) },
    );

    const response = await POST(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "PERMISSION_DENIED" },
    });
  });

  test("denies cross-tenant access even for allowed role", async () => {
    getTokenMock.mockResolvedValue({
      sub: "principal-1",
      tenantId: "school-a",
      role: "principal",
    });
    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-b/assessments/publish",
      { method: "POST", body: JSON.stringify({ draft_id: "draft-1" }) },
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

  test("blocks publish when checklist/approval prerequisites are missing", async () => {
    getTokenMock.mockResolvedValue({
      sub: "coordinator-1",
      tenantId: "school-b",
      role: "coordinator",
    });
    const created = await createDraftPost(
      new NextRequest("http://localhost:3000/api/protected/tenant/school-b/assessments/drafts", {
        method: "POST",
        body: JSON.stringify({
          board: "CBSE",
          class_level: "8",
          subject: "Science",
          topic: "Laws of motion",
        }),
      }),
      { params: Promise.resolve({ tenantId: "school-b" }) },
    );
    const createdPayload = await created.json();
    const draftId = createdPayload.data.draft_id as string;

    const response = await POST(
      new NextRequest("http://localhost:3000/api/protected/tenant/school-b/assessments/publish", {
        method: "POST",
        body: JSON.stringify({ draft_id: draftId }),
      }),
      {
        params: Promise.resolve({ tenantId: "school-b" }),
      },
    );
    expect(response.status).toBe(403);
  });
});
