using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Filters;
using PopeShenoudaSeminary.Helpers;
using PopeShenoudaSeminary.Models;

namespace PopeShenoudaSeminary.Controllers
{
    [SessionAuthorize("Admin")]
    public class AdminController : Controller
    {
        private readonly AppDbContext _context;

        public AdminController(AppDbContext context)
        {
            _context = context;
        }

        public IActionResult Dashboard()
        {
            return View();
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> UploadBook(IFormFile file, string title, int gradeId)
        {
            if (file == null || file.Length == 0)
            {
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "يرجى اختيار ملف الكتاب.";
                return RedirectToAction("Index", "Books");
            }

            var safeFileName = Path.GetFileName(file.FileName);
            var folder = Path.Combine("wwwroot", "books");
            Directory.CreateDirectory(folder);
            var path = Path.Combine(folder, safeFileName);

            using (var stream = new FileStream(path, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var book = new Book
            {
                Title = title,
                FilePath = "/books/" + safeFileName,
                GradeId = gradeId
            };

            _context.Books.Add(book);
            await _context.SaveChangesAsync();

            return RedirectToAction("Index", "Books");
        }

        [HttpGet]
        public async Task<IActionResult> AddStudentGrade()
        {
            await LoadGradeFormDropdownsAsync();

            var model = new StudentSubjectGrade
            {
                Round = 1,
                Year = AcademicYearHelper.NormalizedHistoricalYear,
                IsPublished = true
            };

            return View(model);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> AddStudentGrade(StudentSubjectGrade model, bool? publishImmediately)
        {
            var student = await _context.Users
                .Include(u => u.Role)
                .Include(u => u.Grade)
                .FirstOrDefaultAsync(u => u.Id == model.StudentId && u.Role.Name == "Student");

            if (student == null)
            {
                ModelState.AddModelError(nameof(model.StudentId), "الطالب المحدد غير موجود.");
            }
            else if (!student.GradeId.HasValue || student.GradeId.Value <= 0)
            {
                ModelState.AddModelError(nameof(model.StudentId), "الطالب ليس مسجلاً على فرقة دراسية صالحة.");
            }

            var subject = await _context.Subjects
                .FirstOrDefaultAsync(s => s.Id == model.SubjectId);

            if (subject == null)
            {
                ModelState.AddModelError(nameof(model.SubjectId), "المادة الدراسية المحددة غير موجودة.");
            }
            else if (student?.GradeId != null && subject.GradeId != student.GradeId.Value)
            {
                ModelState.AddModelError(nameof(model.SubjectId), "المادة المختارة لا تتبع الفرقة الدراسية الخاصة بالطالب.");
            }

            if (!AcademicYearHelper.IsValid(model.Year))
            {
                ModelState.AddModelError(nameof(model.Year), "يرجى اختيار عام دراسي صحيح (مثل 2025–2026).");
            }

            if (model.Round != 1 && model.Round != 2)
            {
                ModelState.AddModelError(nameof(model.Round), "الدور الامتحاني يجب أن يكون الدور الأول أو الدور الثاني.");
            }

            if (subject != null && (model.Score < 0 || model.Score > subject.MaxScore))
            {
                ModelState.AddModelError(nameof(model.Score), $"الدرجة يجب أن تكون بين 0 و {subject.MaxScore}.");
            }

            if (student?.GradeId != null && subject != null && AcademicYearHelper.IsValid(model.Year) && (model.Round == 1 || model.Round == 2))
            {
                int gradeId = student.GradeId.Value;

                if (model.Round == 2)
                {
                    bool hasRound1InSelectedYear = await _context.StudentSubjectGrades
                        .AnyAsync(x => x.StudentId == student.Id
                                    && x.GradeId == gradeId
                                    && x.Year == model.Year
                                    && x.Round == 1);

                    bool hasRound1InOtherYear = await _context.StudentSubjectGrades
                        .AnyAsync(x => x.StudentId == student.Id
                                    && x.GradeId == gradeId
                                    && x.Year != model.Year
                                    && x.Round == 1);

                    if (!hasRound1InSelectedYear && hasRound1InOtherYear)
                    {
                        var cohortYear = await _context.StudentSubjectGrades
                            .Where(x => x.StudentId == student.Id && x.GradeId == gradeId && x.Round == 1)
                            .Select(x => x.Year)
                            .OrderByDescending(y => y)
                            .FirstAsync();

                        ModelState.AddModelError(nameof(model.Year),
                            $"نتائج الدور الأول لهذا الطالب في هذه الفرقة مسجلة للعام الدراسي {AcademicYearHelper.Format(cohortYear)}. يجب اختيار نفس العام الدراسي للدور الثاني.");
                    }
                }

                bool duplicateExists = await _context.StudentSubjectGrades
                    .AnyAsync(x => x.StudentId == student.Id
                                && x.SubjectId == subject.Id
                                && x.GradeId == gradeId
                                && x.Year == model.Year
                                && x.Round == model.Round);

                if (duplicateExists)
                {
                    ModelState.AddModelError(string.Empty,
                        $"توجد درجة مسجلة بالفعل للطالب في مادة ({subject.Name}) للعام {AcademicYearHelper.Format(model.Year)} ({AcademicYearHelper.FormatRound(model.Round)}). استخدم التعديل بدلاً من الإضافة.");
                }
            }

            if (!ModelState.IsValid)
            {
                await LoadGradeFormDropdownsAsync();
                return View(model);
            }

            // Explicitly assign IsPublished on every manual Add write path:
            // Round 1 defaults to true; Round 2 defaults to false unless explicitly opted in.
            bool explicitPublished = model.Round == 1
                ? (publishImmediately ?? true)
                : (publishImmediately ?? false);

            var entity = new StudentSubjectGrade
            {
                StudentId = student!.Id,
                SubjectId = subject!.Id,
                GradeId = student.GradeId!.Value,
                Score = model.Score,
                Year = model.Year,
                Round = model.Round,
                IsPublished = explicitPublished
            };

            _context.StudentSubjectGrades.Add(entity);
            await _context.SaveChangesAsync();

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] =
                $"تم حفظ درجة ({subject.Name}) للطالب ({student.FullName}) - {AcademicYearHelper.FormatRound(entity.Round)} ({AcademicYearHelper.Format(entity.Year)}).";

            return RedirectToAction(nameof(AllStudentsGrades), new { year = entity.Year, round = entity.Round });
        }

        [HttpGet]
        public async Task<IActionResult> AllStudentsGrades(int? year = null, int? round = null, string? published = null)
        {
            var query = _context.StudentSubjectGrades
                .Include(g => g.Student)
                .Include(g => g.Subject)
                .Include(g => g.Grade)
                .AsQueryable();

            if (year.HasValue && AcademicYearHelper.IsValid(year.Value))
            {
                query = query.Where(g => g.Year == year.Value);
            }

            if (round.HasValue && (round.Value == 1 || round.Value == 2))
            {
                query = query.Where(g => g.Round == round.Value);
            }

            if (string.Equals(published, "published", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(g => g.IsPublished);
            }
            else if (string.Equals(published, "draft", StringComparison.OrdinalIgnoreCase))
            {
                query = query.Where(g => !g.IsPublished);
            }

            var grades = await query
                .OrderByDescending(g => g.Year)
                .ThenBy(g => g.Round)
                .ThenBy(g => g.GradeId)
                .ThenBy(g => g.Student != null ? g.Student.FullName : string.Empty)
                .ThenBy(g => g.Subject != null ? g.Subject.Name : string.Empty)
                .ToListAsync();

            var dbYears = await _context.StudentSubjectGrades
                .Select(g => g.Year)
                .Distinct()
                .ToListAsync();

            ViewBag.AvailableYears = AcademicYearHelper.BuildSelectableYears(dbYears);
            ViewBag.SelectedYear = year;
            ViewBag.SelectedRound = round;
            ViewBag.SelectedPublished = published ?? string.Empty;
            ViewBag.GradesList = await _context.Grades.OrderBy(g => g.Id).ToListAsync();
            ViewBag.UnpublishedRound2Count = await _context.StudentSubjectGrades
                .CountAsync(g => g.Round == 2 && !g.IsPublished);

            return View(grades);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> TogglePublish(int id, int? year = null, int? round = null, string? published = null)
        {
            var grade = await _context.StudentSubjectGrades
                .Include(g => g.Student)
                .Include(g => g.Subject)
                .FirstOrDefaultAsync(g => g.Id == id);

            if (grade == null)
            {
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "السجل المطلوب غير موجود.";
                return RedirectToAction(nameof(AllStudentsGrades), new { year, round, published });
            }

            grade.IsPublished = !grade.IsPublished;
            await _context.SaveChangesAsync();

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] = grade.IsPublished
                ? $"تم نشر نتيجة ({grade.Subject?.Name}) للطالب ({grade.Student?.FullName})."
                : $"تم إخفاء نتيجة ({grade.Subject?.Name}) للطالب ({grade.Student?.FullName}) كمسودة.";

            return RedirectToAction(nameof(AllStudentsGrades), new { year, round, published });
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> PublishSecondRound(int year, int? gradeId = null)
        {
            if (!AcademicYearHelper.IsValid(year))
            {
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = "يرجى تحديد عام دراسي صحيح قبل النشر.";
                return RedirectToAction(nameof(AllStudentsGrades));
            }

            var drafts = await _context.StudentSubjectGrades
                .Where(g => g.Round == 2
                         && g.Year == year
                         && !g.IsPublished
                         && (!gradeId.HasValue || g.GradeId == gradeId.Value))
                .ToListAsync();

            if (!drafts.Any())
            {
                TempData["AlertType"] = "error";
                TempData["AlertMessage"] = $"لا توجد نتائج دور ثانٍ غير منشورة للعام الدراسي {AcademicYearHelper.Format(year)}.";
                return RedirectToAction(nameof(AllStudentsGrades), new { year, round = 2 });
            }

            foreach (var item in drafts)
            {
                item.IsPublished = true;
            }

            await _context.SaveChangesAsync();

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] = $"تم نشر {drafts.Count} نتيجة للدور الثاني للعام الدراسي {AcademicYearHelper.Format(year)}.";

            return RedirectToAction(nameof(AllStudentsGrades), new { year, round = 2 });
        }

        private async Task LoadGradeFormDropdownsAsync()
        {
            ViewBag.Students = await _context.Users
                .Include(u => u.Role)
                .Include(u => u.Grade)
                .Where(u => u.Role.Name == "Student")
                .OrderBy(u => u.GradeId)
                .ThenBy(u => u.FullName)
                .ToListAsync();

            ViewBag.Subjects = await _context.Subjects
                .Include(s => s.Grade)
                .OrderBy(s => s.GradeId)
                .ThenBy(s => s.Name)
                .ToListAsync();

            var dbYears = await _context.StudentSubjectGrades
                .Select(g => g.Year)
                .Distinct()
                .ToListAsync();

            ViewBag.AcademicYears = AcademicYearHelper.BuildSelectableYears(dbYears);
        }
    }
}
