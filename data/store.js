import bcrypt from 'bcryptjs';

// In-memory store replacing Entity Framework Core AppDbContext
export const roles = [
  { id: 1, name: 'Admin' },
  { id: 2, name: 'Doctor' },
  { id: 3, name: 'Student' }
];

export const grades = [
  { id: 1, name: 'الفرقة الأولى' },
  { id: 2, name: 'الفرقة الثانية' },
  { id: 3, name: 'الفرقة الثالثة' },
  { id: 4, name: 'الفرقة الرابعة' },
  { id: 5, name: 'خريج' }
];

export const subjects = [
  { id: 1, name: 'العلم والكتاب', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 2, name: 'مناهج البحث', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 3, name: 'ل. روحي', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 4, name: 'ل. طقسي', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 5, name: 'ل. عقيدي', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 6, name: 'ل. مقارن', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 7, name: 'ابائيات', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 8, name: 'الحان', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 9, name: 'تاريخ كنيسة', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 10, name: 'تفسير عهد جديد', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 11, name: 'مقدمات عهد جديد', maxScore: 50, minScore: 25, gradeId: 1 },
  { id: 12, name: 'لغة قبطية', maxScore: 100, minScore: 50, gradeId: 1 },
  { id: 13, name: 'العلم والكتاب', maxScore: 100, minScore: 50, gradeId: 2 },
  { id: 14, name: 'مشورة', maxScore: 100, minScore: 50, gradeId: 2 },
  { id: 15, name: 'تربية وعلم نفس', maxScore: 100, minScore: 50, gradeId: 3 },
  { id: 16, name: 'حساب الابقطي', maxScore: 100, minScore: 50, gradeId: 3 },
  { id: 17, name: 'علم المخطوطات', maxScore: 100, minScore: 50, gradeId: 3 },
  { id: 18, name: 'قوانين كنيسة', maxScore: 100, minScore: 50, gradeId: 3 },
  { id: 19, name: 'علم اجتماع', maxScore: 100, minScore: 50, gradeId: 4 },
  { id: 20, name: 'تاريخ اديان', maxScore: 100, minScore: 50, gradeId: 4 },
  { id: 21, name: 'احوال شخصية', maxScore: 100, minScore: 50, gradeId: 4 }
];

export const users = [
  {
    id: 1,
    code: '100',
    fullName: 'إدارة الكلية الإكليريكية',
    nationalId: '29001011400001',
    email: 'admin@seminary.edu',
    passwordHash: bcrypt.hashSync('Admin@123', 10),
    roleId: 1,
    gradeId: null
  },
  {
    id: 2,
    code: '741',
    fullName: 'بيشوي مينا عزيز',
    nationalId: '30101011400123',
    email: 'student@seminary.edu',
    passwordHash: bcrypt.hashSync('Student@123', 10),
    roleId: 3,
    gradeId: 1
  },
  {
    id: 3,
    code: '742',
    fullName: 'مينا جرجس صليب',
    nationalId: '30005121400456',
    email: 'mina@seminary.edu',
    passwordHash: bcrypt.hashSync('Student@123', 10),
    roleId: 3,
    gradeId: 1
  },
  {
    id: 4,
    code: '815',
    fullName: 'مريم فوزي إسكندر',
    nationalId: '30208201400789',
    email: 'mariam@seminary.edu',
    passwordHash: bcrypt.hashSync('Student@123', 10),
    roleId: 3,
    gradeId: 3
  },
  {
    id: 5,
    code: '902',
    fullName: 'جورج ميخائيل تادرس',
    nationalId: '29911151400321',
    email: 'george@seminary.edu',
    passwordHash: bcrypt.hashSync('Student@123', 10),
    roleId: 3,
    gradeId: 4
  }
];

export const books = [
  {
    id: 1,
    title: 'العلم والكتاب - الفرقة الأولى',
    filePath: '/files/application.pdf',
    subjectId: 1,
    gradeId: 1
  },
  {
    id: 2,
    title: 'مقدمات العهد الجديد - د. فيلبس صبري',
    filePath: '/files/application.pdf',
    subjectId: 11,
    gradeId: 1
  },
  {
    id: 3,
    title: 'تاريخ الكنيسة القبطية - الجزء الأول',
    filePath: '/files/application.pdf',
    subjectId: 9,
    gradeId: 1
  },
  {
    id: 4,
    title: 'مبادئ اللغة القبطية البحيرية',
    filePath: '/files/application.pdf',
    subjectId: 12,
    gradeId: 1
  },
  {
    id: 5,
    title: 'المشورة الرعوية - الفرقة الثانية',
    filePath: '/files/application.pdf',
    subjectId: 14,
    gradeId: 2
  },
  {
    id: 6,
    title: 'حساب الأبقطي وعلم المخطوطات',
    filePath: '/files/application.pdf',
    subjectId: 16,
    gradeId: 3
  }
];

export const schedules = [
  { id: 1, day: 'السبت', time: '05:00 PM - 06:30 PM', subjectId: 5, gradeId: 1 },
  { id: 2, day: 'السبت', time: '06:45 PM - 08:15 PM', subjectId: 10, gradeId: 1 },
  { id: 3, day: 'الاثنين', time: '05:00 PM - 06:30 PM', subjectId: 9, gradeId: 1 },
  { id: 4, day: 'الاثنين', time: '06:45 PM - 08:15 PM', subjectId: 12, gradeId: 1 },
  { id: 5, day: 'الثلاثاء', time: '05:00 PM - 06:30 PM', subjectId: 7, gradeId: 1 },
  { id: 6, day: 'الخميس', time: '05:00 PM - 06:30 PM', subjectId: 8, gradeId: 1 },
  { id: 7, day: 'السبت', time: '05:00 PM - 06:30 PM', subjectId: 13, gradeId: 2 },
  { id: 8, day: 'الاثنين', time: '05:00 PM - 06:30 PM', subjectId: 14, gradeId: 2 },
  { id: 9, day: 'السبت', time: '05:00 PM - 06:30 PM', subjectId: 16, gradeId: 3 },
  { id: 10, day: 'الثلاثاء', time: '05:00 PM - 06:30 PM', subjectId: 18, gradeId: 3 },
  { id: 11, day: 'الخميس', time: '05:00 PM - 06:30 PM', subjectId: 20, gradeId: 4 }
];

export const NORMALIZED_HISTORICAL_YEAR = 2026;
export const MIN_VALID_YEAR = 2000;
export const MAX_VALID_YEAR = 2100;

export function isValidAcademicYear(year) {
  const n = Number(year);
  return Number.isInteger(n) && n >= MIN_VALID_YEAR && n <= MAX_VALID_YEAR;
}

export function formatAcademicYear(year) {
  const n = Number(year);
  return isValidAcademicYear(n) ? `${n - 1}–${n}` : 'غير محدد';
}

export function formatRound(round) {
  return Number(round) === 2 ? 'الدور الثاني' : 'الدور الأول';
}

export function getAppreciationLabel(score, maxScore, minScore, round) {
  if (score < minScore) {
    return Number(round) === 2 ? 'راسب' : 'دور ثانٍ';
  }
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  if (pct >= 85) return 'ممتاز';
  if (pct >= 75) return 'جيد جداً';
  if (pct >= 60) return 'جيد';
  return 'مقبول';
}

export function buildSelectableYears(existingYears) {
  const yearSet = new Set([NORMALIZED_HISTORICAL_YEAR, NORMALIZED_HISTORICAL_YEAR + 1]);
  for (const y of existingYears || []) {
    const n = Number(y);
    if (isValidAcademicYear(n)) {
      yearSet.add(n);
    }
  }
  return Array.from(yearSet).sort((a, b) => b - a);
}

export function buildGradeConflictKey(studentId, subjectId, gradeId, year, round) {
  return `${studentId}_${subjectId}_${gradeId}_${year}_${round}`;
}

export const studentSubjectGrades = [
  { id: 1, studentId: 2, subjectId: 1, gradeId: 1, score: 92, year: 2026, round: 1, isPublished: true },
  { id: 2, studentId: 2, subjectId: 3, gradeId: 1, score: 88, year: 2026, round: 1, isPublished: true },
  { id: 3, studentId: 2, subjectId: 5, gradeId: 1, score: 79, year: 2026, round: 1, isPublished: true },
  { id: 4, studentId: 2, subjectId: 9, gradeId: 1, score: 68, year: 2026, round: 1, isPublished: true },
  { id: 5, studentId: 2, subjectId: 11, gradeId: 1, score: 42, year: 2026, round: 1, isPublished: true },
  { id: 6, studentId: 2, subjectId: 12, gradeId: 1, score: 40, year: 2026, round: 1, isPublished: true },
  { id: 7, studentId: 3, subjectId: 1, gradeId: 1, score: 85, year: 2026, round: 1, isPublished: true },
  { id: 8, studentId: 3, subjectId: 5, gradeId: 1, score: 74, year: 2026, round: 1, isPublished: true },
  { id: 9, studentId: 4, subjectId: 16, gradeId: 3, score: 91, year: 2026, round: 1, isPublished: true },
  { id: 10, studentId: 4, subjectId: 18, gradeId: 3, score: 83, year: 2026, round: 1, isPublished: true },
  { id: 11, studentId: 5, subjectId: 20, gradeId: 4, score: 95, year: 2026, round: 1, isPublished: true },
  { id: 12, studentId: 2, subjectId: 12, gradeId: 1, score: 74, year: 2026, round: 2, isPublished: true },
  { id: 13, studentId: 3, subjectId: 12, gradeId: 1, score: 66, year: 2026, round: 2, isPublished: false }
];

// In-memory uploaded PDF buffers so uploaded books can be downloaded within the session
export const uploadedFiles = new Map();

let nextUserId = 6;
let nextBookId = 7;
let nextGradeRecordId = 14;
let nextSubjectId = 22;

export function getNextUserId() {
  return nextUserId++;
}

export function getNextBookId() {
  return nextBookId++;
}

export function getNextGradeRecordId() {
  return nextGradeRecordId++;
}

export function getNextSubjectId() {
  return nextSubjectId++;
}

export function hydrateUser(user) {
  if (!user) return null;
  return {
    ...user,
    role: roles.find((r) => r.id === user.roleId) || null,
    grade: grades.find((g) => g.id === user.gradeId) || null
  };
}

export function hydrateSubject(subject) {
  if (!subject) return null;
  return {
    ...subject,
    grade: grades.find((g) => g.id === subject.gradeId) || null
  };
}

export function hydrateGradeRecord(rec) {
  return {
    ...rec,
    student: users.find((u) => u.id === rec.studentId) || null,
    subject: subjects.find((s) => s.id === rec.subjectId) || null,
    grade: grades.find((g) => g.id === rec.gradeId) || null
  };
}

export function hydrateSchedule(sch) {
  return {
    ...sch,
    subject: subjects.find((s) => s.id === sch.subjectId) || null,
    grade: grades.find((g) => g.id === sch.gradeId) || null
  };
}

export function hydrateBook(book) {
  return {
    ...book,
    subject: subjects.find((s) => s.id === book.subjectId) || null,
    grade: grades.find((g) => g.id === book.gradeId) || null
  };
}
