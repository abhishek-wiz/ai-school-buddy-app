import { describe, expect, test } from "vitest";

import { buildNextPathWithSearch } from "@/lib/auth/auth-redirect";

describe("buildNextPathWithSearch", () => {
  test("preserves query string for post-login redirect", () => {
    expect(buildNextPathWithSearch("/app/grades", "?tab=term2&student=42")).toBe(
      "/app/grades?tab=term2&student=42",
    );
  });
});
