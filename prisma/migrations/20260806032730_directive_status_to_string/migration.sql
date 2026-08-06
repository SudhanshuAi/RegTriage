/*
  Warnings:

  - Changed the type of `status` on the `ComplianceDirective` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "ComplianceDirective" DROP COLUMN "status",
ADD COLUMN     "status" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "ComplianceDirective_authorityId_status_idx" ON "ComplianceDirective"("authorityId", "status");
