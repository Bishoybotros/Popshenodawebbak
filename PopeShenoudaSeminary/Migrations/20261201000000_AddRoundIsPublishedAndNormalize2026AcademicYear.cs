using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PopeShenoudaSeminary.Migrations
{
    /// <inheritdoc />
    public partial class AddRoundIsPublishedAndNormalize2026AcademicYear : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Round",
                table: "StudentSubjectGrades",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<bool>(
                name: "IsPublished",
                table: "StudentSubjectGrades",
                type: "bit",
                nullable: false,
                defaultValue: true);

            // Snapshot exact IDs of historical 2025-2026 records currently stored with Year = 0
            // so Down() can revert only these audited rows without disturbing newer 2026+ records.
            migrationBuilder.Sql(@"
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
    THROW 50001, 'Normalization verification failed: records with Year = 0 still remain.', 1;
END;
");

            migrationBuilder.CreateIndex(
                name: "IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round",
                table: "StudentSubjectGrades",
                columns: new[] { "StudentId", "SubjectId", "GradeId", "Year", "Round" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_StudentSubjectGrades_StudentId_SubjectId_GradeId_Year_Round",
                table: "StudentSubjectGrades");

            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.__StudentSubjectGrades_Year0_Audit', N'U') IS NOT NULL
BEGIN
    UPDATE s
    SET s.[Year] = 0
    FROM dbo.StudentSubjectGrades AS s
    INNER JOIN dbo.__StudentSubjectGrades_Year0_Audit AS a
        ON a.GradeRecordId = s.Id;

    DROP TABLE dbo.__StudentSubjectGrades_Year0_Audit;
END;
");

            migrationBuilder.DropColumn(
                name: "IsPublished",
                table: "StudentSubjectGrades");

            migrationBuilder.DropColumn(
                name: "Round",
                table: "StudentSubjectGrades");
        }
    }
}
