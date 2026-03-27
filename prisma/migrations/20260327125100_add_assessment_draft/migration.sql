CREATE TABLE "AssessmentDraft" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "board" TEXT NOT NULL,
  "classLevel" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssessmentDraft_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AssessmentDraft_tenantId_idx"
  ON "AssessmentDraft"("tenantId");
