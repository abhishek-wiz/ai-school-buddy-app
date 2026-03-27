import { describe, expect, test } from "vitest";

import { getSignInGuidance } from "@/lib/auth/sign-in-guidance";
import { sanitizeNextPath } from "@/lib/auth/safe-next-path";

describe("sign-in next-path sanitization", () => {
  test("falls back to /app for absolute URL", () => {
    expect(sanitizeNextPath("https://attacker.example/evil")).toBe("/app");
  });

  test("falls back to /app for protocol-relative URL", () => {
    expect(sanitizeNextPath("//attacker.example/evil")).toBe("/app");
  });

  test("preserves safe relative path with query", () => {
    expect(sanitizeNextPath("/app/grades?tab=term2")).toBe("/app/grades?tab=term2");
  });
});

describe("sign-in guidance selection", () => {
  test("uses CredentialsSignin from error query parameter", () => {
    expect(getSignInGuidance(undefined, "CredentialsSignin")).toContain(
      "could not verify your credentials",
    );
  });
});
