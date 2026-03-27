import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { requireApiAuthorization } from "@/lib/auth/require-api-auth";

const { getTokenMock, emitAuthEventMock } = vi.hoisted(() => ({
  getTokenMock: vi.fn(),
  emitAuthEventMock: vi.fn(),
}));

vi.mock("next-auth/jwt", () => ({
  getToken: getTokenMock,
}));

vi.mock("@/lib/auth/auth-events", () => ({
  emitAuthEvent: emitAuthEventMock,
}));

describe("requireApiAuthorization event payloads", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
    emitAuthEventMock.mockReset();
  });

  test("emits policy decision denied event with role/action/resource", async () => {
    getTokenMock.mockResolvedValue({
      sub: "teacher-1",
      tenantId: "school-a",
      role: "teacher",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-a/assessments/publish");

    await requireApiAuthorization(request, {
      expectedTenantId: "school-a",
      action: "assessment.publish",
      resource: "assessment.publication",
    });

    expect(emitAuthEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "auth.policy.decision.v1",
        role: "teacher",
        action: "assessment.publish",
        resource: "assessment.publication",
        outcome: "denied",
      }),
    );
  });

  test("emits policy decision success event with role/action/resource", async () => {
    getTokenMock.mockResolvedValue({
      sub: "principal-1",
      tenantId: "school-a",
      role: "principal",
    });
    const request = new NextRequest("http://localhost:3000/api/protected/tenant/school-a/assessments/publish");

    await requireApiAuthorization(request, {
      expectedTenantId: "school-a",
      action: "assessment.publish",
      resource: "assessment.publication",
    });

    expect(emitAuthEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "auth.policy.decision.v1",
        role: "principal",
        action: "assessment.publish",
        resource: "assessment.publication",
        outcome: "success",
      }),
    );
  });
});
