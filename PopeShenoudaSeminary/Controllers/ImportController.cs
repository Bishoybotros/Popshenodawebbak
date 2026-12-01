using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OfficeOpenXml;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Helpers;
using PopeShenoudaSeminary.Models;
using PopeShenoudaSeminary.ViewModels;
using System.Globalization;
using System.Text.Json;

namespace PopeShenoudaSeminary.Controllers
{
    public class ImportController : Controller
    {
        private const string SessionKeyPrefix = "PendingGradeImport_";
        private readonly AppDbContext _context;

        public ImportController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> Index()
        {
            if (HttpContext.Session.GetString("Role") != "Admin")
                return RedirectToAction("Login", "Account");

            var dbYears = await _context.StudentSubjectGrades
                .Select(g => g.Year)
                .Distinct()
                .ToListAsync();

            var vm = new ImportGradesPreviewViewModel
            {
                AvailableYears = AcademicYearHelper.BuildSelectableYears(dbYears),
                SelectedYear = AcademicYearHelper.NormalizedHistoricalYear,
                SelectedRound = 1,
                HasPreview = false
            };

            return View(vm);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> ImportGrades(IFormFile? file, int academicYear, int round)
        {
            if (HttpContext.Session.GetString("Role") != "Admin")
                return RedirectToAction("Login", "Account");

            var dbYears = await _context.StudentSubjectGrades
                .Select(g => g.Year)
                .Distinct()
                .ToListAsync();

            var vm = new ImportGradesPreviewViewModel
            {
                AvailableYears = AcademicYearHelper.BuildSelectableYears(dbYears),
                SelectedYear = AcademicYearHelper.IsValid(academicYear) ? academicYear : (int?)null,
                SelectedRound = (round == 1 || round == 2) ? round : 1,
                HasPreview = false
            };

            if (!AcademicYearHelper.IsValid(academicYear))
            {
                vm.Errors.Add("يرجى اختيار العام الدراسي بشكل صريح وصحيح قبل استيراد الملف.");
                return View("Index", vm);
            }

            if (round != 1 && round != 2)
            {
                vm.Errors.Add("يرجى تحديد الدور الامتحاني (الدور الأول أو الدور الثاني).");
                return View("Index", vm);
            }

            if (file == null || file.Length == 0)
            {
                vm.Errors.Add("لم يتم اختيار ملف.");
                return View("Index", vm);
            }

            if (!Path.GetExtension(file.FileName)
                .Equals(".xlsx", StringComparison.OrdinalIgnoreCase))
            {
                vm.Errors.Add("يرجى رفع ملف Excel بصيغة .xlsx");
                return View("Index", vm);
            }

            try
            {
                ExcelPackage.License.SetNonCommercialOrganization(
                    "Pope Shenouda Seminary");

                var studentsByCode = await _context.Users
                    .Include(u => u.Role)
                    .Include(u => u.Grade)
                    .Where(u => u.Role.Name == "Student" && !string.IsNullOrWhiteSpace(u.Code))
                    .ToDictionaryAsync(u => u.Code.Trim(), u => u, StringComparer.OrdinalIgnoreCase);

                var subjects = await _context.Subjects
                    .Include(s => s.Grade)
                    .ToListAsync();

                bool isHistoricalTarget = academicYear == AcademicYearHelper.NormalizedHistoricalYear;

                var existingGrades = await _context.StudentSubjectGrades
                    .Where(g => g.Round == round
                             && (g.Year == academicYear ||
                                 (isHistoricalTarget && g.Year == AcademicYearHelper.LegacyUnassignedYear)))
                    .ToListAsync();

                var existingMap = existingGrades
                    .GroupBy(g => BuildConflictKey(g.StudentId, g.SubjectId, g.GradeId, academicYear, round))
                    .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.Id).First().Score);

                Dictionary<(int StudentId, int SubjectId, int GradeId), double> round1Map = new();
                HashSet<(int StudentId, int GradeId)> round1CurrentYearSet = new();
                Dictionary<(int StudentId, int GradeId), int> round1OtherYearMap = new();

                if (round == 2)
                {
                    var allRound1 = await _context.StudentSubjectGrades
                        .Where(g => g.Round == 1)
                        .ToListAsync();

                    foreach (var r1 in allRound1)
                    {
                        int effectiveYear = AcademicYearHelper.EffectiveYear(r1.Year);
                        if (!AcademicYearHelper.IsValid(effectiveYear))
                            continue;

                        if (effectiveYear == academicYear)
                        {
                            round1Map[(r1.StudentId, r1.SubjectId, r1.GradeId)] = r1.Score;
                            round1CurrentYearSet.Add((r1.StudentId, r1.GradeId));
                        }
                        else if (!round1OtherYearMap.ContainsKey((r1.StudentId, r1.GradeId)))
                        {
                            round1OtherYearMap[(r1.StudentId, r1.GradeId)] = effectiveYear;
                        }
                    }
                }

                var parsedRows = new List<ImportParsedRowViewModel>();

                using (var package = new ExcelPackage(file.OpenReadStream()))
                {
                    var sheet = package.Workbook.Worksheets.FirstOrDefault();

                    if (sheet == null || sheet.Dimension == null)
                    {
                        vm.Errors.Add("الملف لا يحتوي على بيانات.");
                        return View("Index", vm);
                    }

                    // Column 1 = Student Code | Column 2 = Subject Name | Column 3 = Score
                    for (int row = 2; row <= sheet.Dimension.Rows; row++)
                    {
                        var studentCodeText = sheet.Cells[row, 1].Text.Trim();
                        var subjectName = sheet.Cells[row, 2].Text.Trim();
                        var scoreText = sheet.Cells[row, 3].Text.Trim();

                        if (string.IsNullOrWhiteSpace(studentCodeText) &&
                            string.IsNullOrWhiteSpace(subjectName) &&
                            string.IsNullOrWhiteSpace(scoreText))
                        {
                            continue;
                        }

                        if (string.IsNullOrWhiteSpace(studentCodeText))
                        {
                            vm.Errors.Add($"الصف {row}: كود الطالب فارغ.");
                            continue;
                        }

                        if (string.IsNullOrWhiteSpace(subjectName))
                        {
                            vm.Errors.Add($"الصف {row}: اسم المادة فارغ.");
                            continue;
                        }

                        double score;
                        if (!double.TryParse(scoreText, NumberStyles.Any, CultureInfo.InvariantCulture, out score) &&
                            !double.TryParse(scoreText, NumberStyles.Any, CultureInfo.CurrentCulture, out score))
                        {
                            // Preserve existing convention: non-numeric values such as "غياب" default to 0
                            score = 0;
                        }

                        if (!studentsByCode.TryGetValue(studentCodeText, out var student))
                        {
                            vm.Errors.Add($"الصف {row}: الطالب بالكود ({studentCodeText}) غير موجود.");
                            continue;
                        }

                        if (!student.GradeId.HasValue || student.GradeId.Value <= 0)
                        {
                            vm.Errors.Add($"الصف {row}: الطالب ({student.FullName}) ليس له فرقة دراسية.");
                            continue;
                        }

                        int gradeId = student.GradeId.Value;

                        var subject = subjects.FirstOrDefault(x =>
                            x.GradeId == gradeId &&
                            x.Name.Trim().Equals(subjectName, StringComparison.OrdinalIgnoreCase));

                        if (subject == null)
                        {
                            vm.Errors.Add($"الصف {row}: المادة ({subjectName}) غير موجودة للصف رقم ({gradeId}).");
                            continue;
                        }

                        if (score < 0 || score > subject.MaxScore)
                        {
                            vm.Errors.Add($"الصف {row}: درجة مادة ({subject.Name}) يجب أن تكون بين 0 و {subject.MaxScore}.");
                            continue;
                        }

                        if (round == 2 &&
                            !round1CurrentYearSet.Contains((student.Id, gradeId)) &&
                            round1OtherYearMap.TryGetValue((student.Id, gradeId), out var cohortYear))
                        {
                            vm.Errors.Add(
                                $"الصف {row}: الطالب ({student.FullName}) مسجل في الدور الأول للعام {AcademicYearHelper.Format(cohortYear)} وليس للعام {AcademicYearHelper.Format(academicYear)}.");
                            continue;
                        }

                        string conflictKey = BuildConflictKey(student.Id, subject.Id, gradeId, academicYear, round);

                        parsedRows.Add(new ImportParsedRowViewModel
                        {
                            RowNumber = row,
                            StudentId = student.Id,
                            StudentCode = student.Code,
                            StudentName = student.FullName,
                            GradeId = gradeId,
                            GradeName = student.Grade?.Name ?? $"الفرقة {gradeId}",
                            SubjectId = subject.Id,
                            SubjectName = subject.Name,
                            MaxScore = subject.MaxScore,
                            Score = score,
                            ExistingSameRoundScore = existingMap.TryGetValue(conflictKey, out var exScore) ? (double?)exScore : null,
                            ExistingRound1Score = round == 2 && round1Map.TryGetValue((student.Id, subject.Id, gradeId), out var r1Score)
                                ? (double?)r1Score
                                : null
                        });
                    }
                }

                var grouped = parsedRows
                    .GroupBy(r => BuildConflictKey(r.StudentId, r.SubjectId, r.GradeId, academicYear, round))
                    .ToList();

                foreach (var group in grouped)
                {
                    var items = group.OrderBy(x => x.RowNumber).ToList();
                    if (items.Count == 1)
                    {
                        vm.UniqueRows.Add(items[0]);
                    }
                    else
                    {
                        var first = items[0];
                        vm.DuplicateGroups.Add(new ImportDuplicateGroupViewModel
                        {
                            ConflictKey = group.Key,
                            StudentCode = first.StudentCode,
                            StudentName = first.StudentName,
                            SubjectName = first.SubjectName,
                            GradeName = first.GradeName,
                            ExistingSameRoundScore = first.ExistingSameRoundScore,
                            ConflictingRows = items
                        });
                    }
                }

                vm.TotalValidRows = parsedRows.Count;
                vm.NewRecordsCount = vm.UniqueRows.Count(r => !r.ExistingSameRoundScore.HasValue);
                vm.UpdateRecordsCount = vm.UniqueRows.Count(r => r.ExistingSameRoundScore.HasValue);

                if (!vm.UniqueRows.Any() && !vm.DuplicateGroups.Any())
                {
                    vm.HasPreview = false;
                    return View("Index", vm);
                }

                string token = Guid.NewGuid().ToString("N");
                var payload = new PendingImportSessionPayload
                {
                    AcademicYear = academicYear,
                    Round = round,
                    UniqueRows = vm.UniqueRows,
                    DuplicateGroups = vm.DuplicateGroups
                };

                HttpContext.Session.SetString(SessionKeyPrefix + token, JsonSerializer.Serialize(payload));

                vm.ImportToken = token;
                vm.HasPreview = true;
                return View("Index", vm);
            }
            catch (Exception ex)
            {
                vm.Errors.Add($"حدث خطأ أثناء قراءة الملف: {ex.Message}");
                return View("Index", vm);
            }
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> ConfirmImport(string importToken, Dictionary<string, int>? resolutions)
        {
            if (HttpContext.Session.GetString("Role") != "Admin")
                return RedirectToAction("Login", "Account");

            var dbYears = await _context.StudentSubjectGrades
                .Select(g => g.Year)
                .Distinct()
                .ToListAsync();

            if (string.IsNullOrWhiteSpace(importToken))
            {
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "انتهت صلاحية جلسة الاستيراد. يرجى إعادة رفع الملف.";
                return RedirectToAction(nameof(Index));
            }

            string sessionKey = SessionKeyPrefix + importToken;
            string? serialized = HttpContext.Session.GetString(sessionKey);
            if (string.IsNullOrWhiteSpace(serialized))
            {
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "تعذر العثور على بيانات المعاينة. يرجى إعادة رفع ملف Excel.";
                return RedirectToAction(nameof(Index));
            }

            var payload = JsonSerializer.Deserialize<PendingImportSessionPayload>(serialized);
            if (payload == null)
            {
                HttpContext.Session.Remove(sessionKey);
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "بيانات المعاينة غير صالحة. يرجى إعادة رفع الملف.";
                return RedirectToAction(nameof(Index));
            }

            resolutions ??= new Dictionary<string, int>();
            var resolvedRows = new List<ImportParsedRowViewModel>(payload.UniqueRows);
            bool hasUnresolvedConflict = false;

            foreach (var group in payload.DuplicateGroups)
            {
                if (!resolutions.TryGetValue(group.ConflictKey, out int selectedRow))
                {
                    hasUnresolvedConflict = true;
                    continue;
                }

                group.SelectedRowNumber = selectedRow;
                if (selectedRow == 0)
                {
                    continue;
                }

                var chosen = group.ConflictingRows.FirstOrDefault(r => r.RowNumber == selectedRow);
                if (chosen == null)
                {
                    hasUnresolvedConflict = true;
                    group.SelectedRowNumber = null;
                    continue;
                }

                resolvedRows.Add(chosen);
            }

            if (hasUnresolvedConflict)
            {
                var vm = new ImportGradesPreviewViewModel
                {
                    ImportToken = importToken,
                    AvailableYears = AcademicYearHelper.BuildSelectableYears(dbYears),
                    SelectedYear = payload.AcademicYear,
                    SelectedRound = payload.Round,
                    HasPreview = true,
                    TotalValidRows = payload.UniqueRows.Count + payload.DuplicateGroups.Sum(g => g.ConflictingRows.Count),
                    NewRecordsCount = payload.UniqueRows.Count(r => !r.ExistingSameRoundScore.HasValue),
                    UpdateRecordsCount = payload.UniqueRows.Count(r => r.ExistingSameRoundScore.HasValue),
                    UniqueRows = payload.UniqueRows,
                    DuplicateGroups = payload.DuplicateGroups,
                    Errors = new List<string>
                    {
                        "يوجد تكرارات داخل ملف Excel. يرجى اختيار الصف المطلوب اعتماده (أو تخطي المادة) لكل حالة تكرار، أو تصحيح الملف وإعادة رفعه."
                    }
                };

                return View("Index", vm);
            }

            if (!resolvedRows.Any())
            {
                HttpContext.Session.Remove(sessionKey);
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "لم يتم حفظ أي سجلات لأن جميع الصفوف تم تخطيها.";
                return RedirectToAction(nameof(Index));
            }

            int insertedCount = 0;
            int updatedCount = 0;
            bool isHistoricalTarget = payload.AcademicYear == AcademicYearHelper.NormalizedHistoricalYear;

            await using var tx = await _context.Database.BeginTransactionAsync();
            try
            {
                var existingGrades = await _context.StudentSubjectGrades
                    .Where(g => g.Round == payload.Round
                             && (g.Year == payload.AcademicYear ||
                                 (isHistoricalTarget && g.Year == AcademicYearHelper.LegacyUnassignedYear)))
                    .ToListAsync();

                var existingMap = existingGrades
                    .GroupBy(g => BuildConflictKey(g.StudentId, g.SubjectId, g.GradeId, payload.AcademicYear, payload.Round))
                    .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.Id).First());

                foreach (var row in resolvedRows)
                {
                    string key = BuildConflictKey(row.StudentId, row.SubjectId, row.GradeId, payload.AcademicYear, payload.Round);
                    if (existingMap.TryGetValue(key, out var existing))
                    {
                        existing.Score = row.Score;
                        existing.IsPublished = payload.Round == 1 ? true : existing.IsPublished;
                        updatedCount++;
                    }
                    else
                    {
                        var entity = new StudentSubjectGrade
                        {
                            StudentId = row.StudentId,
                            SubjectId = row.SubjectId,
                            GradeId = row.GradeId,
                            Year = payload.AcademicYear,
                            Round = payload.Round,
                            Score = row.Score,
                            // Round 1 imports publish immediately; Round 2 imports remain drafts until approved
                            IsPublished = payload.Round == 1
                        };
                        _context.StudentSubjectGrades.Add(entity);
                        existingMap[key] = entity;
                        insertedCount++;
                    }
                }

                await _context.SaveChangesAsync();
                await tx.CommitAsync();
                HttpContext.Session.Remove(sessionKey);
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }

            string statusNote = payload.Round == 2
                ? " (محفوظة كمسودة غير منشورة للطلاب حتى يتم نشرها)"
                : " (منشورة للطلاب)";

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] =
                $"تم اعتماد استيراد {AcademicYearHelper.FormatRound(payload.Round)} للعام {AcademicYearHelper.Format(payload.AcademicYear)}: إضافة {insertedCount} وتحديث {updatedCount}{statusNote}.";

            return RedirectToAction("AllStudentsGrades", "Admin", new
            {
                year = payload.AcademicYear,
                round = payload.Round
            });
        }

        private static string BuildConflictKey(int studentId, int subjectId, int gradeId, int year, int round)
            => $"{studentId}_{subjectId}_{gradeId}_{year}_{round}";
    }
}