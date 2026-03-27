CREATE TABLE "DraftBlueprintConfig" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "sections" JSONB NOT NULL,
  "difficultyTarget" JSONB NOT NULL,
  "totalMarks" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DraftBlueprintConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DraftBlueprintConfig_tenantId_draftId_key"
  ON "DraftBlueprintConfig"("tenantId", "draftId");

CREATE TABLE "DraftChecklistRun" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "issues" JSONB NOT NULL,
  "summary" JSONB NOT NULL,
  "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DraftChecklistRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DraftChecklistRun_tenantId_draftId_runAt_idx"
  ON "DraftChecklistRun"("tenantId", "draftId", "runAt");

CREATE TABLE "DraftApprovalGate" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "approvedByUserId" TEXT,
  "qualityPolicyAck" BOOLEAN NOT NULL DEFAULT false,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DraftApprovalGate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DraftApprovalGate_tenantId_draftId_key"
  ON "DraftApprovalGate"("tenantId", "draftId");
