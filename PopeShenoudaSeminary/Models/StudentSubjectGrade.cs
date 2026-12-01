using System.ComponentModel.DataAnnotations;
using PopeShenoudaSeminary.Helpers;

namespace PopeShenoudaSeminary.Models
{
    public class StudentSubjectGrade
    {
        public int Id { get; set; }

        [Required(ErrorMessage = "يرجى اختيار الطالب")]
        public int StudentId { get; set; }
        public User? Student { get; set; }

        [Required(ErrorMessage = "يرجى اختيار المادة الدراسية")]
        public int SubjectId { get; set; }
        public Subject? Subject { get; set; }

        public Grade? Grade { get; set; }
        public int GradeId { get; set; }

        [Range(0, 1000, ErrorMessage = "الدرجة يجب أن تكون قيمة موجبة صالحة")]
        public double Score { get; set; }

        /// <summary>
        /// 1 = الدور الأول (First Round), 2 = الدور الثاني (Second Round)
        /// </summary>
        [Range(1, 2, ErrorMessage = "يرجى اختيار دور امتحاني صحيح (الأول أو الثاني)")]
        public int Round { get; set; } = 1;

        /// <summary>
        /// Completion year of the academic cycle (e.g., 2026 represents 2025–2026).
        /// </summary>
        [Range(AcademicYearHelper.MinValidYear, AcademicYearHelper.MaxValidYear,
            ErrorMessage = "يرجى تحديد عام دراسي صحيح")]
        public int Year { get; set; }

        /// <summary>
        /// Controls whether the student can view this grade.
        /// Explicitly assigned in all Add, Edit, and Import paths.
        /// </summary>
        public bool IsPublished { get; set; }
    }
}
