import { describe, expect, test } from "vitest";

import { createDraft, validateCreateDraftInput } from "@/features/assessments/draft-store";

describe("draft store", () => {
  test("validates required curriculum context", () => {
    const result = validateCreateDraftInput({
      board: "",
      class_level: "",
      subject: "",
      topic: "",
    });
    expect(result.ok).toBe(false);
  });

  test("creates draft metadata for resume", async () => {
    const created = await createDraft({
      tenantId: "school-a",
      createdByUserId: "teacher-1",
      board: "CBSE",
      classLevel: "8",
      subject: "Science",
      topic: "Light",
    });

    expect(created.status).toBe("draft");
    expect(created.tenantId).toBe("school-a");
  });
});
