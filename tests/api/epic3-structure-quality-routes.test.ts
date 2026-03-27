import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { POST as createDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/route";
import { PUT as blueprintPut } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/blueprint/route";
import {
  GET as checklistGet,
  POST as checklistPost,
} from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/checklist/route";
import { POST as generateDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/generate/route";
import { POST as approvalPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/approval/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("epic 3 routes", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
  });

  test("persists blueprint and returns validation error for invalid difficulty sum", async () => {
    const created = await createDraftPost(
      new NextRequest("http://localhost/api/protected/tenant/school-a/assessments/drafts", {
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

    const invalid = await blueprintPut(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/blueprint`,
        {
          method: "PUT",
          body: JSON.stringify({
            sections: [{ name: "A", marks: 7 }],
            difficulty_target: { easy: 50, medium: 30, hard: 10 },
          }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(invalid.status).toBe(400);

    const valid = await blueprintPut(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/blueprint`,
        {
          method: "PUT",
          body: JSON.stringify({
            sections: [{ name: "A", marks: 7 }],
            difficulty_target: { easy: 40, medium: 40, hard: 20 },
          }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(valid.status).toBe(200);
  });

  test("runs checklist and blocks approval until compliant", async () => {
    const created = await createDraftPost(
      new NextRequest("http://localhost/api/protected/tenant/school-a/assessments/drafts", {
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

    await blueprintPut(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/blueprint`,
        {
          method: "PUT",
          body: JSON.stringify({
            sections: [{ name: "A", marks: 7 }],
            difficulty_target: { easy: 40, medium: 40, hard: 20 },
          }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );

    await checklistPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/checklist`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );

    const denied = await approvalPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/approval`,
        {
          method: "POST",
          body: JSON.stringify({ quality_policy_ack: true }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(denied.status).toBe(403);

    await generateDraftPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    await checklistPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/checklist`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );

    const allowed = await approvalPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/approval`,
        {
          method: "POST",
          body: JSON.stringify({ quality_policy_ack: true }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(allowed.status).toBe(200);

    const checklistRead = await checklistGet(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/checklist`,
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(checklistRead.status).toBe(200);
  });

  test("rejects non-teacher approval attempts", async () => {
    const created = await createDraftPost(
      new NextRequest("http://localhost/api/protected/tenant/school-a/assessments/drafts", {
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

    getTokenMock.mockResolvedValue({
      sub: "coordinator-1",
      tenantId: "school-a",
      role: "coordinator",
    });
    const response = await approvalPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/approval`,
        {
          method: "POST",
          body: JSON.stringify({ quality_policy_ack: true }),
        },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(response.status).toBe(403);
  });

  test("returns standardized timeout error for checklist run", async () => {
    const created = await createDraftPost(
      new NextRequest("http://localhost/api/protected/tenant/school-a/assessments/drafts", {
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

    const timeoutResponse = await checklistPost(
      new NextRequest(
        `http://localhost/api/protected/tenant/school-a/assessments/drafts/${draftId}/checklist?force_timeout=1`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const payload = await timeoutResponse.json();
    expect(timeoutResponse.status).toBe(504);
    expect(payload).toMatchObject({
      error: { code: "CHECKLIST_TIMEOUT" },
    });
  });
});
