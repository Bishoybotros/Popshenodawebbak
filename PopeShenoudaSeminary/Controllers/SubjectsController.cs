using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Filters;
using PopeShenoudaSeminary.Models;

namespace PopeShenoudaSeminary.Controllers
{
    [SessionAuthorize("Admin")]
    public class SubjectsController : Controller
    {
        private readonly AppDbContext _context;

        public SubjectsController(AppDbContext context)
        {
            _context = context;
        }

        public IActionResult Index()
        {
            var subjects = _context.Subjects
                .Include(s => s.Grade)
                .ToList();

            return View(subjects);
        }

        public IActionResult Create()
        {
            ViewBag.Grades = _context.Grades.ToList();
            return View();
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public IActionResult Create(Subject subject)
        {
            _context.Subjects.Add(subject);
            _context.SaveChanges();

            return RedirectToAction(nameof(Index));
        }

        public IActionResult Delete(int id)
        {
            var subject = _context.Subjects.Find(id);
            if (subject == null)
                return NotFound();

            _context.Subjects.Remove(subject);
            _context.SaveChanges();

            return RedirectToAction(nameof(Index));
        }
    }
}
