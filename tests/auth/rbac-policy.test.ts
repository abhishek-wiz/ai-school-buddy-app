import { describe, expect, test } from "vitest";

import { canRolePerform } from "@/lib/auth/rbac-policy";

describe("rbac policy matrix", () => {
  test("default denies when action is not in matrix", () => {
    expect(
      canRolePerform({
        role: "teacher",
        action: "audit.read",
        resource: "audit.logs",
      }),
    ).toBe(false);
  });

  test("allows coordinator to publish assessments", () => {
    expect(
      canRolePerform({
        role: "coordinator",
        action: "assessment.publish",
        resource: "assessment.publication",
      }),
    ).toBe(true);
  });

  test("allows teacher to attempt publish with gate checks", () => {
    expect(
      canRolePerform({
        role: "teacher",
        action: "assessment.publish",
        resource: "assessment.publication",
      }),
    ).toBe(true);
  });
});
