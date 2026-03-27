import type { DraftRecord } from "@/features/assessments/draft-store";

export type GeneratedQuestion = {
  prompt: string;
  marks: number;
  difficulty: "easy" | "medium";
};

export type GenerationResult = {
  status: "success";
  questions: GeneratedQuestion[];
};

export async function generateDraftFromContext(
  draft: DraftRecord,
  options?: { forceFailure?: boolean; forceTimeout?: boolean },
): Promise<GenerationResult> {
  if (options?.forceTimeout) {
    await new Promise(() => {
      // Intentionally unresolved to exercise timeout path in tests.
    });
  }

  if (options?.forceFailure) {
    throw new Error("generation-temporary-failure");
  }

  const baseTopic = draft.topic.trim();
  return {
    status: "success",
    questions: [
      {
        prompt: `Define ${baseTopic} with one classroom example.`,
        marks: 2,
        difficulty: "easy",
      },
      {
        prompt: `Explain the key concepts of ${baseTopic} in your own words.`,
        marks: 5,
        difficulty: "medium",
      },
    ],
  };
}

export async function regenerateSingleQuestion(
  draft: DraftRecord,
  promptSeed: string,
): Promise<GeneratedQuestion> {
  const normalizedTopic = draft.topic.trim();
  const escapedTopic = normalizedTopic.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normalizedSeed = promptSeed
    .replace(/^(Regenerated:\s*)+/i, "")
    .replace(new RegExp(`(\\s*\\(${escapedTopic}\\))+$`, "i"), "")
    .trim();

  return {
    prompt: `Regenerated: ${normalizedSeed} (${normalizedTopic})`,
    marks: 5,
    difficulty: "medium",
  };
}
