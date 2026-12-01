using PopeShenoudaSeminary.Models;

namespace PopeShenoudaSeminary.ViewModels
{
    public class StudentGradesViewModel
    {
        public User Student { get; set; } = new();

        public int SelectedYear { get; set; }

        public List<int> AvailableYears { get; set; } = new();

        public List<StudentSubjectGrade> FirstRoundGrades { get; set; } = new();

        public List<StudentSubjectGrade> SecondRoundGrades { get; set; } = new();

        public bool HasSecondRoundResults => SecondRoundGrades.Any();
    }
}
