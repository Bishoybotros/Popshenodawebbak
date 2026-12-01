using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Filters;
using PopeShenoudaSeminary.Helpers;
using PopeShenoudaSeminary.ViewModels;

namespace PopeShenoudaSeminary.Controllers
{
    [SessionAuthorize("Student")]
    public class StudentController : Controller
    {
        private readonly AppDbContext _context;

        public StudentController(AppDbContext context)
        {
            _context = context;
        }

        public IActionResult Subjects()
        {
            var userId = HttpContext.Session.GetInt32("UserId");
            if (!userId.HasValue)
                return RedirectToAction("Login", "Account");

            var student = _context.Users.FirstOrDefault(u => u.Id == userId.Value);
            if (student == null)
            {
                HttpContext.Session.Clear();
                return RedirectToAction("Login", "Account");
            }

            if (!student.GradeId.HasValue || student.GradeId.Value <= 0)
                return View(new List<Models.Subject>());

            var subjects = _context.Subjects
                .Where(s => s.GradeId == student.GradeId.Value)
                .ToList();

            return View(subjects);
        }

        public IActionResult Books()
        {
            var userId = HttpContext.Session.GetInt32("UserId");
            if (!userId.HasValue)
                return RedirectToAction("Login", "Account");

            var student = _context.Users.FirstOrDefault(u => u.Id == userId.Value);
            if (student == null)
            {
                HttpContext.Session.Clear();
                return RedirectToAction("Login", "Account");
            }

            if (!student.GradeId.HasValue || student.GradeId.Value <= 0)
                return View(new List<Models.Book>());

            var books = _context.Books
                .Where(b => b.GradeId == student.GradeId.Value)
                .ToList();

            return View(books);
        }

        public IActionResult Dashboard()
        {
            var userId = HttpContext.Session.GetInt32("UserId");
            if (!userId.HasValue)
                return RedirectToAction("Login", "Account");

            var student = _context.Users
                .Include(u => u.Grade)
                .FirstOrDefault(u => u.Id == userId.Value);

            if (student == null)
            {
                HttpContext.Session.Clear();
                return RedirectToAction("Login", "Account");
            }

            int gradeId = student.GradeId ?? 0;
            if (gradeId <= 0)
            {
                return View(new StudentDashboardViewModel { Student = student });
            }

            // Preserve existing First Round dashboard metrics cleanly:
            // strictly scope to Round 1, IsPublished, current GradeId, and latest active academic year.
            var publishedFirstRound = _context.StudentSubjectGrades
                .Include(g => g.Subject)
                .Where(g => g.StudentId == userId.Value
                         && g.GradeId == gradeId
                         && g.Round == 1
                         && g.IsPublished
                         && g.Year >= AcademicYearHelper.MinValidYear)
                .ToList();

            int activeYear = publishedFirstRound
                .Select(g => g.Year)
                .OrderByDescending(y => y)
                .FirstOrDefault();

            var firstRoundGrades = activeYear > 0
                ? publishedFirstRound.Where(g => g.Year == activeYear).ToList()
                : new List<Models.StudentSubjectGrade>();

            var model = new StudentDashboardViewModel
            {
                Student = student,
                Subjects = _context.Subjects
                    .Where(s => s.GradeId == gradeId)
                    .ToList(),
                Books = _context.Books
                    .Where(b => b.GradeId == gradeId)
                    .ToList(),
                Grades = firstRoundGrades,
                Schedule = _context.Schedules
                    .Include(s => s.Subject)
                    .Where(s => s.GradeId == gradeId)
                    .ToList()
            };

            return View(model);
        }

        public IActionResult MyGrades(int? year = null)
        {
            var vm = BuildStudentGradesViewModel(year);
            if (vm == null)
                return RedirectToAction("Login", "Account");

            return View(vm.FirstRoundGrades);
        }

        public IActionResult Grades(int? year = null)
        {
            var vm = BuildStudentGradesViewModel(year);
            if (vm == null)
                return RedirectToAction("Login", "Account");

            return View(vm);
        }

        private StudentGradesViewModel? BuildStudentGradesViewModel(int? year)
        {
            var userId = HttpContext.Session.GetInt32("UserId");
            if (!userId.HasValue)
                return null;

            var student = _context.Users
                .Include(u => u.Grade)
                .FirstOrDefault(u => u.Id == userId.Value);

            if (student == null)
            {
                HttpContext.Session.Clear();
                return null;
            }

            if (!student.GradeId.HasValue || student.GradeId.Value <= 0)
            {
                return new StudentGradesViewModel
                {
                    Student = student
                };
            }

            int gradeId = student.GradeId.Value;

            var publishedGrades = _context.StudentSubjectGrades
                .Include(x => x.Subject)
                .Include(x => x.Grade)
                .Where(x => x.StudentId == userId.Value
                         && x.GradeId == gradeId
                         && x.IsPublished
                         && x.Year >= AcademicYearHelper.MinValidYear)
                .ToList();

            var availableYears = publishedGrades
                .Select(x => x.Year)
                .Distinct()
                .OrderByDescending(y => y)
                .ToList();

            int selectedYear = (year.HasValue && availableYears.Contains(year.Value))
                ? year.Value
                : availableYears.FirstOrDefault();

            var yearGrades = selectedYear > 0
                ? publishedGrades.Where(x => x.Year == selectedYear).ToList()
                : new List<Models.StudentSubjectGrade>();

            return new StudentGradesViewModel
            {
                Student = student,
                SelectedYear = selectedYear,
                AvailableYears = availableYears,
                FirstRoundGrades = yearGrades.Where(x => x.Round == 1).ToList(),
                SecondRoundGrades = yearGrades.Where(x => x.Round == 2).ToList()
            };
        }
    }
}
