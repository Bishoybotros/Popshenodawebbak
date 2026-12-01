using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PopeShenoudaSeminary.Data;
using PopeShenoudaSeminary.Filters;
using PopeShenoudaSeminary.Models;

namespace PopeShenoudaSeminary.Controllers
{
    [SessionAuthorize("Admin")]
    public class BooksController : Controller
    {
        private readonly AppDbContext _context;

        public BooksController(AppDbContext context)
        {
            _context = context;
        }

        public IActionResult Index()
        {
            var books = _context.Books
                .Include(b => b.Grade)
                .ToList();

            return View(books);
        }

        public IActionResult Create()
        {
            ViewBag.Grades = _context.Grades.ToList();
            return View();
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Create(IFormFile file, Book book)
        {
            if (file == null || file.Length == 0)
            {
                ModelState.AddModelError(string.Empty, "يرجى اختيار ملف الكتاب.");
                ViewBag.Grades = _context.Grades.ToList();
                return View(book);
            }

            var safeFileName = Path.GetFileName(file.FileName);
            var folder = Path.Combine("wwwroot", "books");
            Directory.CreateDirectory(folder);
            var path = Path.Combine(folder, safeFileName);

            using (var stream = new FileStream(path, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            book.FilePath = "/books/" + safeFileName;

            _context.Books.Add(book);
            await _context.SaveChangesAsync();

            return RedirectToAction(nameof(Index));
        }
    }
}
