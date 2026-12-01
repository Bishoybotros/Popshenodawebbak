-- =============================================================================
-- Pope Shenouda Seminary - Second Round Support & 2025-2026 Year Normalization
-- Target Database: db_aa1648_popshenoda
-- Academic Year Representation: 2026 (= 2025-2026 academic cycle)
-- IMPORTANT: Take a full .bak database backup BEFORE executing Section 2.
-- =============================================================================

/* -----------------------------------------------------------------------------
   SECTION 1: PRE-MIGRATION VALIDATION QUERIES (READ-ONLY)
   Verify baseline row count (expected: 2,611 with Year = 0), zero duplicates,
   and zero orphan foreign keys before altering the schema or data.
----------------------------------------------------------------------------- */
SELECT [Year], GradeId, COUNT(*) AS [RowCount], SUM(Score) AS ScoreChecksum
FROM dbo.StudentSubjectGrades
GROUP BY [Year], GradeId
ORDER BY [Year], GradeId;

SELECT StudentId, SubjectId, GradeId, [Year], COUNT(*) AS DupCount
FROM dbo.StudentSubjectGrades
GROUP BY StudentId, SubjectId, GradeId, [Year]
HAVING COUNT(*) > 1;

SELECT COUNT(*) AS InvalidOrphanRows
FROM dbo.StudentSubjectGrades AS ssg
LEFT JOIN dbo.Users AS u ON u.Id = ssg.StudentId
LEFT JOIN dbo.Subjects AS sub ON sub.Id = ssg.SubjectId
LEFT JOIN dbo.Grades AS g ON g.Id = ssg.GradeId
WHERE u.Id IS NULL OR sub.Id IS NULL OR g.Id IS NULL OR ssg.GradeId <= 0;


/* -----------------------------------------------------------------------------
   SECTION 2: TRANSACTIONAL MIGRATION & NORMALIZATION (IDEMPOTENT)
   Mirrors EF Core migration:
   20261201000000_AddRoundIsPublishedAndNormalize2026AcademicYear
----------------------------------------------------------------------------- */
/*
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.StudentSubjectGrades', N'Round') IS NULL
BEGIN
    ALTER TABLE dbo.StudentSubjectGrades
    ADD [Round] INT NOT NULL CONSTRAINT DF_StudentSubjectGrades_Round DEFAULT (1);
END;

IF COL_LENGTH(N'dbo.StudentSubjectGrades', N'IsPublished') IS NULL
BEGIN
    ALTER TABLE dbo.StudentSubjectGrades
    ADD IsPublished BIT NOT NULL CONSTRAINT DF_StudentSubjectGrades_IsPublished DEFAULT (1);
END;

IF OBJECT_ID(N'dbo.__StudentSubjectGrades_Year0_Audit', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.__StudentSubjectGrades_Year0_Audit (
        GradeRecordId INT NOT NULL CONSTRAINT PK___StudentSubjectGrades_Year0_Audit PRIMARY KEY
    );
END;

INSERT INTO dbo.__StudentSubjectGrades_Year0_Audit (GradeRecordId)
SELECT s.Id
FROM dbo.StudentSubjectGrades AS s
WHERE s.[Year] = 0
  AND NOT EXISTS (
      SELECT 1
      FROM dbo.__StudentSubjectGrades_Year0_Audit AS a
      WHERE a.GradeRecordId = s.Id
  );

UPDATE dbo.StudentSubjectGrades
SET [Year] = 2026,
    [Round] = 1,
    IsPublished = 1
WHERE [Year] = 0;

IF EXISTS (SELECT 1 FROM dbo.StudentSubjectGrades WHERE [Year] = 0)
BEGIN
    THROW 50001, 'Normalization failed: rows with Year = 0 still remain.', 1;
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.StudentSubjectGrades')
      AND name = N'IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round'
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round
    ON dbo.StudentSubjectGrades (StudentId, SubjectId, GradeId, [Year], [Round]);
END;

IF NOT EXISTS (
    SELECT 1
    FROM dbo.__EFMigrationsHistory
    WHERE MigrationId = N'20261201000000_AddRoundIsPublishedAndNormalize2026AcademicYear'
)
BEGIN
    INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
    VALUES (N'20261201000000_AddRoundIsPublishedAndNormalize2026AcademicYear', N'9.0.1');
END;

COMMIT TRANSACTION;
*/


/* -----------------------------------------------------------------------------
   SECTION 3: POST-MIGRATION VERIFICATION QUERIES (READ-ONLY)
----------------------------------------------------------------------------- */
/*
SELECT COUNT(*) AS RemainingYearZero
FROM dbo.StudentSubjectGrades
WHERE [Year] = 0;

SELECT [Year], [Round], IsPublished, GradeId, COUNT(*) AS [RowCount], SUM(Score) AS ScoreChecksum
FROM dbo.StudentSubjectGrades
GROUP BY [Year], [Round], IsPublished, GradeId
ORDER BY GradeId, [Year], [Round];

SELECT COUNT(*) AS AuditedHistoricalRows
FROM dbo.__StudentSubjectGrades_Year0_Audit;

SELECT name, is_unique
FROM sys.indexes
WHERE object_id = OBJECT_ID(N'dbo.StudentSubjectGrades')
  AND name = N'IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round';

SELECT TOP 5 MigrationId, ProductVersion
FROM dbo.__EFMigrationsHistory
ORDER BY MigrationId DESC;
*/


/* -----------------------------------------------------------------------------
   SECTION 4: REVERSIBLE ROLLBACK SCRIPT (IF EVER NEEDED)
   Restores Year = 0 strictly for audited historical IDs without altering newer rows.
----------------------------------------------------------------------------- */
/*
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.StudentSubjectGrades')
      AND name = N'IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round'
)
BEGIN
    DROP INDEX IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round
    ON dbo.StudentSubjectGrades;
END;

IF OBJECT_ID(N'dbo.__StudentSubjectGrades_Year0_Audit', N'U') IS NOT NULL
BEGIN
    UPDATE s
    SET s.[Year] = 0
    FROM dbo.StudentSubjectGrades AS s
    INNER JOIN dbo.__StudentSubjectGrades_Year0_Audit AS a
        ON a.GradeRecordId = s.Id;

    DROP TABLE dbo.__StudentSubjectGrades_Year0_Audit;
END;

IF OBJECT_ID(N'dbo.DF_StudentSubjectGrades_IsPublished', N'D') IS NOT NULL
    ALTER TABLE dbo.StudentSubjectGrades DROP CONSTRAINT DF_StudentSubjectGrades_IsPublished;
IF COL_LENGTH(N'dbo.StudentSubjectGrades', N'IsPublished') IS NOT NULL
    ALTER TABLE dbo.StudentSubjectGrades DROP COLUMN IsPublished;

IF OBJECT_ID(N'dbo.DF_StudentSubjectGrades_Round', N'D') IS NOT NULL
    ALTER TABLE dbo.StudentSubjectGrades DROP CONSTRAINT DF_StudentSubjectGrades_Round;
IF COL_LENGTH(N'dbo.StudentSubjectGrades', N'Round') IS NOT NULL
    ALTER TABLE dbo.StudentSubjectGrades DROP COLUMN [Round];

DELETE FROM dbo.__EFMigrationsHistory
WHERE MigrationId = N'20261201000000_AddRoundIsPublishedAndNormalize2026AcademicYear';

COMMIT TRANSACTION;
*/
