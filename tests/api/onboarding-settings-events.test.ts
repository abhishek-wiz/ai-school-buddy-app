import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { PUT } from "@/app/api/protected/tenant/[tenantId]/onboarding/settings/route";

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

describe("onboarding settings events", () => {
  beforeEach(() => {
    getTokenMock.mockReset();
    emitAuthEventMock.mockReset();
  });

  test("emits success event for valid onboarding update", async () => {
    getTokenMock.mockResolvedValue({
      sub: "school-admin-1",
      tenantId: "school-a",
      role: "school_admin",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
      {
        method: "PUT",
        body: JSON.stringify({
          board_curriculum: "CBSE",
          grade_bands: ["6-8"],
          subject_defaults: ["Mathematics"],
          pilot_departments: [],
          rollout_state: "draft",
        }),
      },
    );

    await PUT(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });

    expect(emitAuthEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "onboarding.settings.update.v1",
        action: "onboarding.write",
        resource: "onboarding.settings",
        outcome: "success",
      }),
    );
  });

  test("emits denied event for invalid onboarding payload", async () => {
    getTokenMock.mockResolvedValue({
      sub: "school-admin-1",
      tenantId: "school-a",
      role: "school_admin",
    });

    const request = new NextRequest(
      "http://localhost:3000/api/protected/tenant/school-a/onboarding/settings",
      {
        method: "PUT",
        body: JSON.stringify({
          board_curriculum: "",
          grade_bands: [],
          subject_defaults: [],
          pilot_departments: [],
          rollout_state: "draft",
        }),
      },
    );

    await PUT(request, {
      params: Promise.resolve({ tenantId: "school-a" }),
    });

    expect(emitAuthEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "onboarding.settings.update.v1",
        action: "onboarding.write",
        resource: "onboarding.settings",
        outcome: "denied",
      }),
    );
  });
});
