-- CreateEnum
CREATE TYPE "Region" AS ENUM ('US', 'EU', 'UK', 'JP', 'CA', 'OTHER');

-- CreateEnum
CREATE TYPE "DirectiveType" AS ENUM ('GUIDANCE', 'WARNING_LETTER', 'RECALL', 'LABELING_UPDATE', 'GMP_ALERT', 'OTHER');

-- CreateEnum
CREATE TYPE "DirectiveStatus" AS ENUM ('ACTIVE', 'SUPERSEDED', 'WITHDRAWN', 'DRAFT');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "ActionItemStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'RESOLVED', 'DISMISSED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('STATUS_CHANGE', 'CREATE', 'UPDATE', 'FLAG_DETECTED');

-- CreateEnum
CREATE TYPE "DataQualityFlag" AS ENUM ('MISSING_EFFECTIVE_DATE', 'MISSING_DEADLINE', 'CONFLICTING_STATUS', 'MALFORMED_REFERENCE', 'ORPHAN_ACTION', 'DUPLICATE_REFERENCE', 'INVALID_SEVERITY_PAIRING', 'EMPTY_TITLE');

-- CreateTable
CREATE TABLE "RegulatoryAuthority" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" "Region" NOT NULL,
    "website" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegulatoryAuthority_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplianceDirective" (
    "id" TEXT NOT NULL,
    "authorityId" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "directiveType" "DirectiveType" NOT NULL,
    "status" "DirectiveStatus" NOT NULL,
    "severity" "Severity" NOT NULL,
    "effectiveDate" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplianceDirective_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionItem" (
    "id" TEXT NOT NULL,
    "directiveId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "ActionItemStatus" NOT NULL,
    "assignee" TEXT,
    "dueDate" TIMESTAMP(3),
    "priority" "Severity" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "actionItemId" TEXT,
    "directiveId" TEXT,
    "fromValue" TEXT,
    "toValue" TEXT,
    "actor" TEXT NOT NULL DEFAULT 'officer',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataQualityIssue" (
    "id" TEXT NOT NULL,
    "flag" "DataQualityFlag" NOT NULL,
    "message" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "directiveId" TEXT,
    "actionItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataQualityIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RegulatoryAuthority_code_key" ON "RegulatoryAuthority"("code");

-- CreateIndex
CREATE INDEX "ComplianceDirective_authorityId_status_idx" ON "ComplianceDirective"("authorityId", "status");

-- CreateIndex
CREATE INDEX "ComplianceDirective_severity_idx" ON "ComplianceDirective"("severity");

-- CreateIndex
CREATE INDEX "ComplianceDirective_effectiveDate_idx" ON "ComplianceDirective"("effectiveDate");

-- CreateIndex
CREATE INDEX "ActionItem_status_idx" ON "ActionItem"("status");

-- CreateIndex
CREATE INDEX "ActionItem_dueDate_idx" ON "ActionItem"("dueDate");

-- CreateIndex
CREATE INDEX "ActionItem_priority_idx" ON "ActionItem"("priority");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "DataQualityIssue_directiveId_idx" ON "DataQualityIssue"("directiveId");

-- CreateIndex
CREATE INDEX "DataQualityIssue_actionItemId_idx" ON "DataQualityIssue"("actionItemId");

-- CreateIndex
CREATE INDEX "DataQualityIssue_flag_idx" ON "DataQualityIssue"("flag");

-- CreateIndex
CREATE UNIQUE INDEX "DataQualityIssue_flag_entityType_entityId_key" ON "DataQualityIssue"("flag", "entityType", "entityId");

-- AddForeignKey
ALTER TABLE "ComplianceDirective" ADD CONSTRAINT "ComplianceDirective_authorityId_fkey" FOREIGN KEY ("authorityId") REFERENCES "RegulatoryAuthority"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionItem" ADD CONSTRAINT "ActionItem_directiveId_fkey" FOREIGN KEY ("directiveId") REFERENCES "ComplianceDirective"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actionItemId_fkey" FOREIGN KEY ("actionItemId") REFERENCES "ActionItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_directiveId_fkey" FOREIGN KEY ("directiveId") REFERENCES "ComplianceDirective"("id") ON DELETE SET NULL ON UPDATE CASCADE;
