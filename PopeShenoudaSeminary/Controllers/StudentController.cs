using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Helpers;
using PopeShenoudaSeminary.ViewModels;

namespace PopeShenoudaSeminary.Controllers
{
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

            if (userId == null)
                return RedirectToAction("Login", "Account");

            var student = _context.Users
                .FirstOrDefault(u => u.Id == userId);

            if (student == null)
                return RedirectToAction("Login", "Account");

            var subjects = _context.Subjects
                .Where(s => s.GradeId == student.GradeId)
                .ToList();

            return View(subjects);
        }
        public IActionResult Books()
        {
            var userId = HttpContext.Session.GetInt32("UserId");
            if (userId == null)
                return RedirectToAction("Login", "Account");

            var student = _context.Users.FirstOrDefault(u => u.Id == userId);
            if (student == null)
                return RedirectToAction("Login", "Account");

            var books = _context.Books
                .Where(b => b.GradeId == student.GradeId)
                .ToList();

            return View(books);
        }

        public IActionResult Dashboard()
        {
            var userId = HttpContext.Session.GetInt32("UserId");

            if (userId == null)
                return RedirectToAction("Login", "Account");

            var student = _context.Users.FirstOrDefault(u => u.Id == userId);
            if (student == null)
                return RedirectToAction("Login", "Account");

            // Preserve existing First Round Dashboard behavior cleanly, including legacy Year = 0 rows
            var firstRoundCandidates = _context.StudentSubjectGrades
                .Include(g => g.Subject)
                .Where(g => g.StudentId == userId.Value
                         && (!student.GradeId.HasValue || g.GradeId == student.GradeId.Value)
                         && g.Round == 1
                         && g.IsPublished)
                .ToList();

            int activeYear = firstRoundCandidates
                .Select(g => AcademicYearHelper.EffectiveYear(g.Year))
                .Where(AcademicYearHelper.IsValid)
                .OrderByDescending(y => y)
                .FirstOrDefault();

            var firstRoundGrades = activeYear > 0
                ? firstRoundCandidates
                    .Where(g => AcademicYearHelper.EffectiveYear(g.Year) == activeYear)
                    .ToList()
                : firstRoundCandidates;

            var model = new StudentDashboardViewModel
            {
                Subjects = _context.Subjects
                    .Where(s => s.GradeId == student.GradeId)
                    .ToList(),
                Student = student,
                Books = _context.Books
                    .Where(b => b.GradeId == student.GradeId)
                    .ToList(),
                Grades = firstRoundGrades,
                Schedule = _context.Schedules
                    .Include(s => s.Subject)
                    .Where(s => s.GradeId == student.GradeId)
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
                return null;

            var query = _context.StudentSubjectGrades
                .Include(x => x.Subject)
                .Include(x => x.Grade)
                .Where(x => x.StudentId == userId.Value && x.IsPublished);

            if (student.GradeId.HasValue && student.GradeId.Value > 0)
            {
                int gradeId = student.GradeId.Value;
                query = query.Where(x => x.GradeId == gradeId);
            }

            var publishedGrades = query.ToList();

            var availableYears = publishedGrades
                .Select(x => AcademicYearHelper.EffectiveYear(x.Year))
                .Where(AcademicYearHelper.IsValid)
                .Distinct()
                .OrderByDescending(y => y)
                .ToList();

            int selectedYear = (year.HasValue && availableYears.Contains(year.Value))
                ? year.Value
                : availableYears.FirstOrDefault();

            var yearGrades = selectedYear > 0
                ? publishedGrades.Where(x => AcademicYearHelper.EffectiveYear(x.Year) == selectedYear).ToList()
                : publishedGrades;

            return new StudentGradesViewModel
            {
                Student = student,
                SelectedYear = selectedYear,
                AvailableYears = availableYears,
                FirstRoundGrades = yearGrades.Where(x => x.Round != 2).ToList(),
                SecondRoundGrades = yearGrades.Where(x => x.Round == 2).ToList()
            };
        }
    }
}