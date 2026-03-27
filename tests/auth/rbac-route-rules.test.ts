import { describe, expect, test } from "vitest";

import { isRoleAllowedForPath } from "@/lib/auth/rbac-route-rules";

describe("rbac route rules", () => {
  test("allows school admin into admin route", () => {
    expect(isRoleAllowedForPath("/app/admin", "school_admin")).toBe(true);
  });

  test("denies teacher from admin route", () => {
    expect(isRoleAllowedForPath("/app/admin", "teacher")).toBe(false);
  });

  test("does not overmatch sibling path names", () => {
    expect(isRoleAllowedForPath("/app/administrator", "teacher")).toBe(true);
  });

  test("allows unrestricted route for any role", () => {
    expect(isRoleAllowedForPath("/app", "teacher")).toBe(true);
  });
});
