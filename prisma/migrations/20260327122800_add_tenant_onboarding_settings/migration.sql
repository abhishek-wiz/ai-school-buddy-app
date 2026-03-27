CREATE TABLE "TenantOnboardingSettings" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "boardCurriculum" TEXT NOT NULL,
  "gradeBands" TEXT[] NOT NULL DEFAULT '{}',
  "subjectDefaults" TEXT[] NOT NULL DEFAULT '{}',
  "pilotDepartments" TEXT[] NOT NULL DEFAULT '{}',
  "rolloutState" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TenantOnboardingSettings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TenantOnboardingSettings_tenantId_key"
  ON "TenantOnboardingSettings"("tenantId");
