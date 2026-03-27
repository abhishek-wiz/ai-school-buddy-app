import { describe, expect, test } from "vitest";

import { regenerateSingleQuestion } from "@/features/assessments/generation-service";

describe("regenerateSingleQuestion", () => {
  test("does not stack regenerated prefix and topic suffix", async () => {
    const draft = {
      id: "draft-1",
      tenantId: "school-a",
      createdByUserId: "teacher-1",
      board: "CBSE",
      classLevel: "8",
      subject: "Science",
      topic: "Light",
      status: "draft",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const regenerated = await regenerateSingleQuestion(
      draft,
      "Regenerated: Regenerated: Define Light with one classroom example. (Light) (Light)",
    );

    expect(regenerated.prompt).toBe("Regenerated: Define Light with one classroom example. (Light)");
  });
});
