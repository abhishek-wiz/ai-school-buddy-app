CREATE TABLE "DraftQuestion" (
  "id" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "marks" INTEGER NOT NULL,
  "difficulty" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DraftQuestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DraftQuestion_draftId_tenantId_idx"
  ON "DraftQuestion"("draftId", "tenantId");
