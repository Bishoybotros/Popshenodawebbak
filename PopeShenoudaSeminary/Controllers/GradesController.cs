using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Filters;
using PopeShenoudaSeminary.Helpers;
using PopeShenoudaSeminary.Models;

namespace PopeShenoudaSeminary.Controllers
{
    [SessionAuthorize("Admin")]
    public class GradesController : Controller
    {
        private readonly AppDbContext _context;

        public GradesController(AppDbContext context)
        {
            _context = context;
        }

        // GET: Grades
        public IActionResult Index()
        {
            return RedirectToAction("AllStudentsGrades", "Admin");
        }

        // GET: Create
        public async Task<IActionResult> Create()
        {
            await LoadDropdownsAsync();
            return View(new StudentSubjectGrade
            {
                Round = 1,
                Year = AcademicYearHelper.NormalizedHistoricalYear,
                IsPublished = true
            });
        }

        // POST: Create
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Create(StudentSubjectGrade grade, bool? publishImmediately)
        {
            var student = await _context.Users
                .Include(u => u.Role)
                .FirstOrDefaultAsync(u => u.Id == grade.StudentId && u.Role.Name == "Student");

            if (student == null)
            {
                ModelState.AddModelError(nameof(grade.StudentId), "الطالب المحدد غير موجود.");
            }
            else if (!student.GradeId.HasValue || student.GradeId.Value <= 0)
            {
                ModelState.AddModelError(nameof(grade.StudentId), "الطالب ليس له فرقة دراسية مسجلة.");
            }

            var subject = await _context.Subjects.FirstOrDefaultAsync(s => s.Id == grade.SubjectId);
            if (subject == null)
            {
                ModelState.AddModelError(nameof(grade.SubjectId), "المادة المحددة غير موجودة.");
            }
            else if (student?.GradeId != null && subject.GradeId != student.GradeId.Value)
            {
                ModelState.AddModelError(nameof(grade.SubjectId), "المادة لا تنتمي إلى الفرقة الدراسية الخاصة بالطالب.");
            }

            if (!AcademicYearHelper.IsValid(grade.Year))
            {
                ModelState.AddModelError(nameof(grade.Year), "يرجى اختيار عام دراسي صحيح.");
            }

            if (grade.Round != 1 && grade.Round != 2)
            {
                ModelState.AddModelError(nameof(grade.Round), "الدور الامتحاني غير صحيح.");
            }

            if (subject != null && (grade.Score < 0 || grade.Score > subject.MaxScore))
            {
                ModelState.AddModelError(nameof(grade.Score), $"الدرجة يجب أن تكون بين 0 و {subject.MaxScore}.");
            }

            if (student?.GradeId != null && subject != null && AcademicYearHelper.IsValid(grade.Year) && (grade.Round == 1 || grade.Round == 2))
            {
                bool exists = await _context.StudentSubjectGrades.AnyAsync(x =>
                    x.StudentId == student.Id &&
                    x.SubjectId == subject.Id &&
                    x.GradeId == student.GradeId.Value &&
                    x.Year == grade.Year &&
                    x.Round == grade.Round);

                if (exists)
                {
                    ModelState.AddModelError(string.Empty,
                        "توجد درجة مسجلة بالفعل لنفس الطالب والمادة والعام الدراسي والدور الامتحاني.");
                }
            }

            if (!ModelState.IsValid)
            {
                await LoadDropdownsAsync();
                return View(grade);
            }

            grade.GradeId = student!.GradeId!.Value;
            grade.IsPublished = grade.Round == 1
                ? (publishImmediately ?? true)
                : (publishImmediately ?? false);

            _context.StudentSubjectGrades.Add(grade);
            await _context.SaveChangesAsync();

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] = "تمت إضافة الدرجة بنجاح.";

            return RedirectToAction("AllStudentsGrades", "Admin", new { year = grade.Year, round = grade.Round });
        }

        // GET: Edit
        [HttpGet]
        public async Task<IActionResult> EditStudentGrade(int id)
        {
            var grade = await _context.StudentSubjectGrades
                .Include(x => x.Student)
                .Include(x => x.Subject)
                .Include(x => x.Grade)
                .FirstOrDefaultAsync(x => x.Id == id);

            if (grade == null)
                return NotFound();

            await LoadDropdownsAsync();
            return View(grade);
        }

        // POST: Edit
        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> EditStudentGrade(StudentSubjectGrade model)
        {
            var grade = await _context.StudentSubjectGrades
                .FirstOrDefaultAsync(x => x.Id == model.Id);

            if (grade == null)
                return NotFound();

            var student = await _context.Users
                .Include(u => u.Role)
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
                ModelState.AddModelError(nameof(model.SubjectId), "المادة المحددة غير موجودة.");
            }
            else if (student?.GradeId != null && subject.GradeId != student.GradeId.Value)
            {
                ModelState.AddModelError(nameof(model.SubjectId), "المادة المختارة لا تتبع الفرقة الدراسية الخاصة بالطالب.");
            }

            if (!AcademicYearHelper.IsValid(model.Year))
            {
                ModelState.AddModelError(nameof(model.Year), "يرجى اختيار عام دراسي صحيح.");
            }

            if (model.Round != 1 && model.Round != 2)
            {
                ModelState.AddModelError(nameof(model.Round), "الدور الامتحاني غير صحيح.");
            }

            if (subject != null && (model.Score < 0 || model.Score > subject.MaxScore))
            {
                ModelState.AddModelError(nameof(model.Score), $"الدرجة يجب أن تكون بين 0 و {subject.MaxScore}.");
            }

            if (student?.GradeId != null && subject != null && AcademicYearHelper.IsValid(model.Year) && (model.Round == 1 || model.Round == 2))
            {
                int targetGradeId = student.GradeId.Value;

                if (model.Round == 2)
                {
                    bool hasRound1InSelectedYear = await _context.StudentSubjectGrades
                        .AnyAsync(x => x.Id != model.Id
                                    && x.StudentId == student.Id
                                    && x.GradeId == targetGradeId
                                    && x.Year == model.Year
                                    && x.Round == 1);

                    bool hasRound1InOtherYear = await _context.StudentSubjectGrades
                        .AnyAsync(x => x.Id != model.Id
                                    && x.StudentId == student.Id
                                    && x.GradeId == targetGradeId
                                    && x.Year != model.Year
                                    && x.Round == 1);

                    if (!hasRound1InSelectedYear && hasRound1InOtherYear)
                    {
                        var cohortYear = await _context.StudentSubjectGrades
                            .Where(x => x.StudentId == student.Id && x.GradeId == targetGradeId && x.Round == 1)
                            .Select(x => x.Year)
                            .OrderByDescending(y => y)
                            .FirstAsync();

                        ModelState.AddModelError(nameof(model.Year),
                            $"نتائج الدور الأول لهذا الطالب في هذه الفرقة للعام {AcademicYearHelper.Format(cohortYear)}. يجب اختيار نفس العام الدراسي للدور الثاني.");
                    }
                }

                // Edit & duplicate protection (especially when changing Round 1 <-> Round 2 or Year)
                bool conflictingRecordExists = await _context.StudentSubjectGrades
                    .AnyAsync(x => x.Id != model.Id
                                && x.StudentId == student.Id
                                && x.SubjectId == subject.Id
                                && x.GradeId == targetGradeId
                                && x.Year == model.Year
                                && x.Round == model.Round);

                if (conflictingRecordExists)
                {
                    ModelState.AddModelError(string.Empty,
                        $"لا يمكن حفظ التعديل لأن هناك سجلاً آخر مسجلاً لنفس الطالب ومادة ({subject.Name}) في {AcademicYearHelper.FormatRound(model.Round)} للعام {AcademicYearHelper.Format(model.Year)}.");
                }
            }

            if (!ModelState.IsValid)
            {
                await LoadDropdownsAsync();
                return View(model);
            }

            grade.StudentId = student!.Id;
            grade.SubjectId = subject!.Id;
            grade.GradeId = student.GradeId!.Value;
            grade.Year = model.Year;
            grade.Round = model.Round;
            grade.Score = model.Score;
            // Explicitly persist IsPublished bound from the edit form
            grade.IsPublished = model.IsPublished;

            await _context.SaveChangesAsync();

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] = "تم تعديل الدرجة بنجاح.";

            return RedirectToAction("AllStudentsGrades", "Admin", new { year = grade.Year, round = grade.Round });
        }

        // GET: Delete
        public async Task<IActionResult> Delete(int id)
        {
            var grade = await _context.StudentSubjectGrades
                .Include(g => g.Student)
                .Include(g => g.Subject)
                .Include(g => g.Grade)
                .FirstOrDefaultAsync(g => g.Id == id);

            if (grade == null)
                return NotFound();

            return View(grade);
        }

        // POST: Delete
        [HttpPost, ActionName("Delete")]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> DeleteConfirmed(int id)
        {
            var grade = await _context.StudentSubjectGrades
                .FirstOrDefaultAsync(g => g.Id == id);

            if (grade == null)
                return NotFound();

            int? deletedYear = AcademicYearHelper.IsValid(grade.Year) ? grade.Year : null;
            int deletedRound = grade.Round;

            _context.StudentSubjectGrades.Remove(grade);
            await _context.SaveChangesAsync();

            TempData["AlertType"] = "success";
            TempData["AlertMessage"] = "تم حذف الدرجة بنجاح.";

            return RedirectToAction("AllStudentsGrades", "Admin", new { year = deletedYear, round = deletedRound });
        }

        private async Task LoadDropdownsAsync()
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
