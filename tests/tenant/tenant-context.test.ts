import { describe, expect, test } from "vitest";

import {
  ensureTenantMatch,
  resolveTenantContext,
} from "@/lib/tenant/tenant-context";

describe("tenant context", () => {
  test("resolves tenant context when claims include tenant id", () => {
    const context = resolveTenantContext({
      userId: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });

    expect(context).toEqual({ tenantId: "school-a" });
  });

  test("requires exact tenant match to allow access", () => {
    expect(ensureTenantMatch("school-a", "school-a")).toBe(true);
    expect(ensureTenantMatch("school-a", "school-b")).toBe(false);
    expect(ensureTenantMatch("school-a", null)).toBe(false);
  });
});
