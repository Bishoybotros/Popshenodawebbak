using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Helpers;
using PopeShenoudaSeminary.Models;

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
        if (HttpContext.Session.GetString("Role") != "Admin")
            return RedirectToAction("Login", "Account");

        return RedirectToAction("AllStudentsGrades", "Admin");
    }

    // GET: Create (reuses Views/Admin/AddStudentGrade.cshtml because Views/Grades/Create.cshtml does not exist)
    public IActionResult Create()
    {
        if (HttpContext.Session.GetString("Role") != "Admin")
            return RedirectToAction("Login", "Account");

        return RedirectToAction("AddStudentGrade", "Admin");
    }

    // POST: Create
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(StudentSubjectGrade grade)
    {
        if (HttpContext.Session.GetString("Role") != "Admin")
            return Unauthorized();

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
            int gradeId = student.GradeId.Value;
            bool isHistoricalTarget = grade.Year == AcademicYearHelper.NormalizedHistoricalYear;

            if (grade.Round == 2)
            {
                var studentRound1Years = await _context.StudentSubjectGrades
                    .Where(x => x.StudentId == student.Id
                             && x.GradeId == gradeId
                             && x.Round == 1)
                    .Select(x => x.Year)
                    .ToListAsync();

                var effectiveRound1Years = studentRound1Years
                    .Select(AcademicYearHelper.EffectiveYear)
                    .Where(AcademicYearHelper.IsValid)
                    .Distinct()
                    .ToList();

                if (effectiveRound1Years.Any() && !effectiveRound1Years.Contains(grade.Year))
                {
                    int cohortYear = effectiveRound1Years.OrderByDescending(y => y).First();
                    ModelState.AddModelError(nameof(grade.Year),
                        $"نتائج الدور الأول لهذا الطالب في هذه الفرقة مسجلة للعام الدراسي {AcademicYearHelper.Format(cohortYear)}. يجب اختيار نفس العام الدراسي للدور الثاني.");
                }
            }

            bool exists = await _context.StudentSubjectGrades.AnyAsync(x =>
                x.StudentId == student.Id &&
                x.SubjectId == subject.Id &&
                x.GradeId == gradeId &&
                x.Round == grade.Round &&
                (x.Year == grade.Year ||
                 (isHistoricalTarget && x.Year == AcademicYearHelper.LegacyUnassignedYear)));

            if (exists)
            {
                ModelState.AddModelError(string.Empty,
                    "توجد درجة مسجلة بالفعل لنفس الطالب والمادة والعام الدراسي والدور الامتحاني.");
            }
        }

        if (!ModelState.IsValid)
        {
            await LoadDropdownsAsync();
            return View("~/Views/Admin/AddStudentGrade.cshtml", grade);
        }

        grade.GradeId = student!.GradeId!.Value;
        _context.StudentSubjectGrades.Add(grade);
        await _context.SaveChangesAsync();

        TempData["AlertType"] = "success";
        TempData["AlertMessage"] = "تمت إضافة الدرجة بنجاح.";

        return RedirectToAction("AllStudentsGrades", "Admin", new { year = grade.Year, round = grade.Round });
    }

    // GET: Edit
    public async Task<IActionResult> EditStudentGrade(int id)
    {
        if (HttpContext.Session.GetString("Role") != "Admin")
            return RedirectToAction("Login", "Account");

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
        if (HttpContext.Session.GetString("Role") != "Admin")
            return Unauthorized();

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

        // Preserve legacy Year = 0 if editing an unnormalized record without reassigning its Year
        bool preserveLegacyYear = grade.Year == AcademicYearHelper.LegacyUnassignedYear &&
                                  model.Year == AcademicYearHelper.LegacyUnassignedYear;

        if (!preserveLegacyYear && !AcademicYearHelper.IsValid(model.Year))
        {
            ModelState.AddModelError(nameof(model.Year), "يرجى اختيار عام دراسي صحيح.");
        }

        if (model.Round != 1 && model.Round != 2)
        {
            ModelState.AddModelError(nameof(model.Round), "الدور الامتحاني غير صحيح.");
        }

        if (model.Round == 2 && model.Year == AcademicYearHelper.LegacyUnassignedYear)
        {
            ModelState.AddModelError(nameof(model.Year), "يرجى تحديد العام الدراسي الصريح (مثل 2025–2026) للدور الثاني.");
        }

        if (subject != null && (model.Score < 0 || model.Score > subject.MaxScore))
        {
            ModelState.AddModelError(nameof(model.Score), $"الدرجة يجب أن تكون بين 0 و {subject.MaxScore}.");
        }

        if (student?.GradeId != null && subject != null && (preserveLegacyYear || AcademicYearHelper.IsValid(model.Year)) && (model.Round == 1 || model.Round == 2))
        {
            int targetGradeId = student.GradeId.Value;
            int effectiveYear = AcademicYearHelper.EffectiveYear(model.Year);
            bool isHistoricalTarget = effectiveYear == AcademicYearHelper.NormalizedHistoricalYear;

            if (model.Round == 2)
            {
                var studentRound1Years = await _context.StudentSubjectGrades
                    .Where(x => x.Id != model.Id
                             && x.StudentId == student.Id
                             && x.GradeId == targetGradeId
                             && x.Round == 1)
                    .Select(x => x.Year)
                    .ToListAsync();

                var effectiveRound1Years = studentRound1Years
                    .Select(AcademicYearHelper.EffectiveYear)
                    .Where(AcademicYearHelper.IsValid)
                    .Distinct()
                    .ToList();

                if (effectiveRound1Years.Any() && !effectiveRound1Years.Contains(effectiveYear))
                {
                    int cohortYear = effectiveRound1Years.OrderByDescending(y => y).First();
                    ModelState.AddModelError(nameof(model.Year),
                        $"نتائج الدور الأول لهذا الطالب في هذه الفرقة للعام {AcademicYearHelper.Format(cohortYear)}. يجب اختيار نفس العام الدراسي للدور الثاني.");
                }
            }

            bool conflictingRecordExists = await _context.StudentSubjectGrades
                .AnyAsync(x => x.Id != model.Id
                            && x.StudentId == student.Id
                            && x.SubjectId == subject.Id
                            && x.GradeId == targetGradeId
                            && x.Round == model.Round
                            && (x.Year == model.Year ||
                                (isHistoricalTarget && (x.Year == AcademicYearHelper.NormalizedHistoricalYear ||
                                                        x.Year == AcademicYearHelper.LegacyUnassignedYear))));

            if (conflictingRecordExists)
            {
                ModelState.AddModelError(string.Empty,
                    $"لا يمكن حفظ التعديل لأن هناك سجلاً آخر مسجلاً لنفس الطالب ومادة ({subject.Name}) في {AcademicYearHelper.FormatRound(model.Round)} للعام {AcademicYearHelper.Format(effectiveYear)}.");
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
        grade.IsPublished = model.IsPublished;

        await _context.SaveChangesAsync();

        TempData["AlertType"] = "success";
        TempData["AlertMessage"] = "تم تعديل الدرجة بنجاح.";

        int redirectYear = AcademicYearHelper.EffectiveYear(grade.Year);
        return RedirectToAction("AllStudentsGrades", "Admin", new
        {
            year = AcademicYearHelper.IsValid(redirectYear) ? redirectYear : (int?)null,
            round = grade.Round
        });
    }

    // GET: Delete (Views/Grades/Delete.cshtml does not exist; deletion is triggered via POST from AllStudentsGrades)
    public IActionResult Delete(int id)
    {
        if (HttpContext.Session.GetString("Role") != "Admin")
            return RedirectToAction("Login", "Account");

        return RedirectToAction("AllStudentsGrades", "Admin");
    }

    // POST: Delete
    [HttpPost, ActionName("Delete")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteConfirmed(int id)
    {
        if (HttpContext.Session.GetString("Role") != "Admin")
            return Unauthorized();

        var grade = await _context.StudentSubjectGrades
            .FirstOrDefaultAsync(g => g.Id == id);

        if (grade == null)
            return NotFound();

        int effectiveYear = AcademicYearHelper.EffectiveYear(grade.Year);
        int? deletedYear = AcademicYearHelper.IsValid(effectiveYear) ? effectiveYear : (int?)null;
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