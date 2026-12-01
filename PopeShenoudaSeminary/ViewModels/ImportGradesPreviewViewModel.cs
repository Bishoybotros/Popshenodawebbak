namespace PopeShenoudaSeminary.ViewModels
{
    public class ImportGradesPreviewViewModel
    {
        public string? ImportToken { get; set; }

        public int? SelectedYear { get; set; }

        public int SelectedRound { get; set; } = 1;

        public List<int> AvailableYears { get; set; } = new();

        public bool HasPreview { get; set; }

        public int TotalValidRows { get; set; }

        public int NewRecordsCount { get; set; }

        public int UpdateRecordsCount { get; set; }

        public List<ImportParsedRowViewModel> UniqueRows { get; set; } = new();

        public List<ImportDuplicateGroupViewModel> DuplicateGroups { get; set; } = new();

        public List<string> Errors { get; set; } = new();

        public bool HasConflicts => DuplicateGroups.Any();

        public bool CanConfirm => HasPreview && !string.IsNullOrWhiteSpace(ImportToken) &&
                                  (UniqueRows.Any() || DuplicateGroups.Any());
    }

    public class ImportParsedRowViewModel
    {
        public int RowNumber { get; set; }

        public int StudentId { get; set; }

        public string StudentCode { get; set; } = string.Empty;

        public string StudentName { get; set; } = string.Empty;

        public int GradeId { get; set; }

        public string GradeName { get; set; } = string.Empty;

        public int SubjectId { get; set; }

        public string SubjectName { get; set; } = string.Empty;

        public int MaxScore { get; set; }

        public double Score { get; set; }

        public double? ExistingSameRoundScore { get; set; }

        public double? ExistingRound1Score { get; set; }
    }

    public class ImportDuplicateGroupViewModel
    {
        public string ConflictKey { get; set; } = string.Empty;

        public string StudentCode { get; set; } = string.Empty;

        public string StudentName { get; set; } = string.Empty;

        public string SubjectName { get; set; } = string.Empty;

        public string GradeName { get; set; } = string.Empty;

        public double? ExistingSameRoundScore { get; set; }

        public List<ImportParsedRowViewModel> ConflictingRows { get; set; } = new();

        /// <summary>
        /// Explicit choice made by the admin: > 0 selects that Excel RowNumber, 0 skips the conflicting group.
        /// </summary>
        public int? SelectedRowNumber { get; set; }
    }

    public class PendingImportSessionPayload
    {
        public int AcademicYear { get; set; }

        public int Round { get; set; }

        public List<ImportParsedRowViewModel> UniqueRows { get; set; } = new();

        public List<ImportDuplicateGroupViewModel> DuplicateGroups { get; set; } = new();
    }
}
