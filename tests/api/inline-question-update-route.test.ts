import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { POST as createDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/route";
import { POST as generateDraftPost } from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/generate/route";
import {
  POST as regenerateQuestionPost,
  PUT as editQuestionPut,
} from "@/app/api/protected/tenant/[tenantId]/assessments/drafts/[draftId]/questions/[questionId]/route";

const { getTokenMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

describe("inline question edit/regenerate", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
  });

  test("updates only one question in-place", async () => {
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

    const generated = await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const generatedPayload = await generated.json();
    const targetQuestionId = generatedPayload.data.questions[0].id as string;

    const response = await editQuestionPut(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/questions/${targetQuestionId}`,
        {
          method: "PUT",
          body: JSON.stringify({ prompt: "Updated prompt only" }),
        },
      ),
      {
        params: Promise.resolve({
          tenantId: "school-a",
          draftId,
          questionId: targetQuestionId,
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      data: { question_id: targetQuestionId, prompt: "Updated prompt only" },
    });
  });

  test("regenerates only target question and preserves sibling count", async () => {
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

    const generated = await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const generatedPayload = await generated.json();
    const targetQuestionId = generatedPayload.data.questions[0].id as string;
    const siblingCount = generatedPayload.data.questions.length;

    const response = await regenerateQuestionPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/questions/${targetQuestionId}`,
        { method: "POST", body: JSON.stringify({}) },
      ),
      {
        params: Promise.resolve({
          tenantId: "school-a",
          draftId,
          questionId: targetQuestionId,
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      data: { question_id: targetQuestionId, sibling_questions_count: siblingCount },
    });
  });

  test("returns standardized malformed-json error for inline edit", async () => {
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

    const generated = await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const generatedPayload = await generated.json();
    const targetQuestionId = generatedPayload.data.questions[0].id as string;

    const response = await editQuestionPut(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/questions/${targetQuestionId}`,
        {
          method: "PUT",
          body: "{bad-json",
        },
      ),
      {
        params: Promise.resolve({
          tenantId: "school-a",
          draftId,
          questionId: targetQuestionId,
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });

  test("blocks cross-tenant inline edit attempts", async () => {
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

    const generated = await generateDraftPost(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-a/assessments/drafts/${draftId}/generate`,
        { method: "POST" },
      ),
      { params: Promise.resolve({ tenantId: "school-a", draftId }) },
    );
    const generatedPayload = await generated.json();
    const targetQuestionId = generatedPayload.data.questions[0].id as string;

    const response = await editQuestionPut(
      new NextRequest(
        `http://localhost:3000/api/protected/tenant/school-b/assessments/drafts/${draftId}/questions/${targetQuestionId}`,
        {
          method: "PUT",
          body: JSON.stringify({ prompt: "Should fail" }),
        },
      ),
      {
        params: Promise.resolve({
          tenantId: "school-b",
          draftId,
          questionId: targetQuestionId,
        }),
      },
    );
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({
      error: { code: "tenant_forbidden" },
    });
  });
});
