import { describe, expect, test } from "vitest";

import {
  getOnboardingSettingsForTenant,
  upsertOnboardingSettingsForTenant,
  validateOnboardingSettingsInput,
} from "@/features/tenant-admin/onboarding-settings-store";

describe("onboarding settings store", () => {
  test("validates required onboarding input", () => {
    const validation = validateOnboardingSettingsInput({
      boardCurriculum: "",
      gradeBands: [],
      subjectDefaults: [],
      pilotDepartments: [],
      rolloutState: "draft",
    });
    expect(validation.ok).toBe(false);
  });

  test("keeps tenant data isolated", async () => {
    const tenantA = await getOnboardingSettingsForTenant("school-a");
    await upsertOnboardingSettingsForTenant("school-b", {
      boardCurriculum: "ICSE",
      gradeBands: ["9-10"],
      subjectDefaults: ["Physics"],
      pilotDepartments: ["Science"],
      rolloutState: "active",
    });
    const tenantAAfter = await getOnboardingSettingsForTenant("school-a");

    expect(tenantAAfter.boardCurriculum).toBe(tenantA.boardCurriculum);
  });
});
