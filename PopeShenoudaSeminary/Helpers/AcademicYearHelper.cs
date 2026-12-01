namespace PopeShenoudaSeminary.Helpers
{
    public static class AcademicYearHelper
    {
        /// <summary>
        /// Integer year representing the 2025–2026 seminary academic cycle
        /// (classes begin Oct 2025, First Round exams May 2026, Second Round exams Sep 2026).
        /// </summary>
        public const int NormalizedHistoricalYear = 2026;

        public const int MinValidYear = 2000;
        public const int MaxValidYear = 2100;

        public static bool IsValid(int year)
            => year >= MinValidYear && year <= MaxValidYear;

        public static string Format(int year)
            => IsValid(year) ? $"{year - 1}–{year}" : "غير محدد";

        public static string FormatRound(int round)
            => round == 2 ? "الدور الثاني" : "الدور الأول";

        public static string GetAppreciationLabel(double score, int maxScore, int minScore, int round)
        {
            if (score < minScore)
            {
                return round == 2 ? "راسب" : "دور ثانٍ";
            }

            double percentage = maxScore > 0 ? (score / maxScore) * 100.0 : 0.0;

            return percentage >= 85 ? "ممتاز"
                : percentage >= 75 ? "جيد جداً"
                : percentage >= 60 ? "جيد"
                : "مقبول";
        }

        public static List<int> BuildSelectableYears(IEnumerable<int> existingYears)
        {
            var years = existingYears
                .Where(IsValid)
                .ToHashSet();

            years.Add(NormalizedHistoricalYear);
            years.Add(NormalizedHistoricalYear + 1);

            return years.OrderByDescending(y => y).ToList();
        }
    }
}
