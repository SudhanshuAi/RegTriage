-- Volume counts
SELECT 'authorities' AS metric, COUNT(*)::text AS value FROM "RegulatoryAuthority"
UNION ALL SELECT 'directives', COUNT(*)::text FROM "ComplianceDirective"
UNION ALL SELECT 'action_items', COUNT(*)::text FROM "ActionItem"
UNION ALL SELECT 'audit_logs', COUNT(*)::text FROM "AuditLog";

-- EDGE-1: ACTIVE with null effectiveDate
SELECT 'EDGE-1' AS edge, COUNT(*) AS n
FROM "ComplianceDirective"
WHERE status = 'ACTIVE' AND "effectiveDate" IS NULL;

-- EDGE-2: invalid status string (not a DirectiveStatus enum label)
SELECT 'EDGE-2' AS edge, id, status
FROM "ComplianceDirective"
WHERE status NOT IN ('ACTIVE', 'SUPERSEDED', 'WITHDRAWN', 'DRAFT');

-- EDGE-3: malformed referenceCode
SELECT 'EDGE-3' AS edge, id, "referenceCode"
FROM "ComplianceDirective"
WHERE title LIKE '[EDGE-3%';

-- EDGE-4: empty / whitespace title or empty summary on EDGE-4 row
SELECT 'EDGE-4' AS edge, id, quote_literal(title) AS title_lit, quote_literal(summary) AS summary_lit
FROM "ComplianceDirective"
WHERE id IN (
  SELECT id FROM "ComplianceDirective" WHERE BTRIM(title) = '' OR title ~ '^\s+$'
);

-- EDGE-5: action dueDate earlier than directive effectiveDate
SELECT 'EDGE-5' AS edge, a.id AS action_id, a."dueDate", d."effectiveDate"
FROM "ActionItem" a
JOIN "ComplianceDirective" d ON d.id = a."directiveId"
WHERE a."dueDate" IS NOT NULL
  AND d."effectiveDate" IS NOT NULL
  AND a."dueDate" < d."effectiveDate";

-- EDGE-6: PENDING actions on WITHDRAWN directives
SELECT 'EDGE-6' AS edge, COUNT(*) AS pending_on_withdrawn
FROM "ActionItem" a
JOIN "ComplianceDirective" d ON d.id = a."directiveId"
WHERE d.status = 'WITHDRAWN' AND a.status = 'PENDING';

-- EDGE-7: duplicate referenceCode values
SELECT 'EDGE-7' AS edge, "referenceCode", COUNT(*) AS rows
FROM "ComplianceDirective"
GROUP BY "referenceCode"
HAVING COUNT(*) > 1;
