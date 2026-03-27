import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { POST as createDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/route";
import { POST as generateDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/generate/route";
import { POST as savePost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/save/route";
import {
  GET as resumeGet,
  POST as draftActionPost,
} from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/route";
import { PUT as editQuestionPut } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/questions/[questionId]/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("save, resume and duplicate draft", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("saves and resumes a tenant-scoped draft", async () => {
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

    await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );

    const saved = await savePost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/save`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    expect(saved.status).toBe(200);

    const resumed = await resumeGet(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}`,
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const resumedPayload = await resumed.json();
    expect(resumed.status).toBe(200);
    expect(resumedPayload).toMatchObject({
      data: { draft: { draft_id: draftId, status: "saved" } },
    });
  });

  test("duplicates draft into isolated copy identity", async () => {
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

    const duplicate = await draftActionPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}?action=duplicate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const duplicatePayload = await duplicate.json();
    expect(duplicate.status).toBe(201);
    expect(duplicatePayload.data.duplicated_draft_id).not.toBe(draftId);
  });

  test("blocks cross-tenant save attempts", async () => {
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

    const response = await savePost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/save`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-b", draftId }) },
    );
    const payload = await response.json();
    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "tenant_forbidden" },
    });
  });

  test("returns standardized not-found on resume missing draft", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    const response = await resumeGet(
      new NextRequest("http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/draft-missing"),
      { params: Promise.resolve({ tenantId: "school-a", draftId: "draft-missing" }) },
    );
    const payload = await response.json();
    expect(response.status).toBe(404);
    expect(payload).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });

  test("keeps source questions intact after editing duplicate", async () => {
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
    const sourceDraftId = createdPayload.data.draft_id as string;

    await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${sourceDraftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId: sourceDraftId }) },
    );

    const duplicate = await draftActionPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${sourceDraftId}?action=duplicate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId: sourceDraftId }) },
    );
    const duplicatePayload = await duplicate.json();
    const duplicateDraftId = duplicatePayload.data.duplicated_draft_id as string;

    const sourceResume = await resumeGet(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${sourceDraftId}`,
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId: sourceDraftId }) },
    );
    const sourcePayloadBefore = await sourceResume.json();
    const sourceQuestionId = sourcePayloadBefore.data.questions[0].id as string;
    const sourcePromptBefore = sourcePayloadBefore.data.questions[0].prompt as string;

    const duplicateResume = await resumeGet(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${duplicateDraftId}`,
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId: duplicateDraftId }) },
    );
    const duplicatePayloadResume = await duplicateResume.json();
    const duplicateQuestionId = duplicatePayloadResume.data.questions[0].id as string;

    await editQuestionPut(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${duplicateDraftId}/questions/${duplicateQuestionId}`,
        { method: "PUT", body: JSON.stringify({ prompt: "Only duplicate updated" }) },
      ),
      {
        params: Promise.resolve({
          tenantId: "school-a",
          draftId: duplicateDraftId,
          questionId: duplicateQuestionId,
        }),
      },
    );

    const sourceResumeAfter = await resumeGet(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${sourceDraftId}`,
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId: sourceDraftId }) },
    );
    const sourcePayloadAfter = await sourceResumeAfter.json();
    expect(sourcePayloadAfter.data.questions[0].id).toBe(sourceQuestionId);
    expect(sourcePayloadAfter.data.questions[0].prompt).toBe(sourcePromptBefore);
  });
});
