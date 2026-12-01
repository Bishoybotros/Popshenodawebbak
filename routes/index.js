import express from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import * as XLSX from 'xlsx';
import path from 'path';
import crypto from 'crypto';
import {
  roles,
  grades,
  subjects,
  users,
  books,
  schedules,
  studentSubjectGrades,
  uploadedFiles,
  NORMALIZED_HISTORICAL_YEAR,
  isValidAcademicYear,
  formatAcademicYear,
  formatRound,
  getAppreciationLabel,
  buildSelectableYears,
  buildGradeConflictKey,
  getNextUserId,
  getNextBookId,
  getNextGradeRecordId,
  hydrateUser,
  hydrateSubject,
  hydrateGradeRecord,
  hydrateSchedule,
  hydrateBook
} from '../data/store.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.use((req, res, next) => {
  res.locals.academicHelper = {
    NORMALIZED_HISTORICAL_YEAR,
    isValidAcademicYear,
    formatAcademicYear,
    formatRound,
    getAppreciationLabel
  };
  next();
});

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/Account/Login');
  }
  next();
}

function requireRole(roleName) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.redirect('/Account/Login');
    }
    if (req.session.user.roleName !== roleName) {
      return res.status(403).send('غير مصرح لك بالوصول إلى هذه الصفحة');
    }
    next();
  };
}

const requireAdmin = requireRole('Admin');
const requireStudent = requireRole('Student');

function setFlash(req, type, message) {
  req.session.flash = { type, message };
}

function buildAdminGradesQueryString({ year, round, published }) {
  const params = new URLSearchParams();
  if (year && isValidAcademicYear(year)) params.set('year', String(year));
  if (round === 1 || round === 2) params.set('round', String(round));
  if (published === 'published' || published === 'draft') params.set('published', published);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function getGradeFormDropdowns() {
  const studentUsers = users
    .filter((u) => u.roleId === 3)
    .map(hydrateUser)
    .sort((a, b) => (a.gradeId || 0) - (b.gradeId || 0) || a.fullName.localeCompare(b.fullName, 'ar'));

  const hydratedSubjects = subjects
    .map(hydrateSubject)
    .sort((a, b) => a.gradeId - b.gradeId || a.name.localeCompare(b.name, 'ar'));

  const academicYears = buildSelectableYears(studentSubjectGrades.map((g) => g.year));

  return { students: studentUsers, subjects: hydratedSubjects, academicYears };
}

function buildStudentGradesData(student, requestedYear) {
  if (!student || !student.gradeId || student.gradeId <= 0) {
    return {
      student: hydrateUser(student),
      selectedYear: 0,
      availableYears: [],
      firstRoundGrades: [],
      secondRoundGrades: [],
      hasSecondRoundResults: false
    };
  }

  const gradeId = student.gradeId;
  const publishedGrades = studentSubjectGrades
    .filter(
      (g) =>
        g.studentId === student.id &&
        g.gradeId === gradeId &&
        g.isPublished === true &&
        isValidAcademicYear(g.year)
    )
    .map(hydrateGradeRecord);

  const availableYears = Array.from(new Set(publishedGrades.map((g) => g.year))).sort((a, b) => b - a);

  const reqY = Number(requestedYear);
  const selectedYear =
    Number.isInteger(reqY) && availableYears.includes(reqY)
      ? reqY
      : availableYears[0] || 0;

  const yearGrades = selectedYear > 0 ? publishedGrades.filter((g) => g.year === selectedYear) : [];
  const firstRoundGrades = yearGrades.filter((g) => g.round === 1);
  const secondRoundGrades = yearGrades.filter((g) => g.round === 2);

  return {
    student: hydrateUser(student),
    selectedYear,
    availableYears,
    firstRoundGrades,
    secondRoundGrades,
    hasSecondRoundResults: secondRoundGrades.length > 0
  };
}

// ==========================================
// HOME CONTROLLER
// ==========================================
router.get(['/', '/Home', '/Home/Index'], (req, res) => {
  res.renderPage('home/index', {
    title: 'الرئيسية',
    description: 'كلية البابا شنودة الثالث الإكليريكية بشبرا الخيمة - Pope Shenouda Seminary'
  });
});

router.get('/Home/About', (req, res) => {
  res.renderPage('home/about', { title: 'عن الكلية' });
});

router.get('/Home/Teachers', (req, res) => {
  res.renderPage('home/teachers', { title: 'أعضاء هيئة التدريس' });
});

router.get('/Home/Student', (req, res) => {
  res.renderPage('home/student', { title: 'عن الكلية' });
});

router.get('/Home/Privacy', (req, res) => {
  res.renderPage('home/privacy', { title: 'Privacy Policy' });
});

// ==========================================
// ACCOUNT CONTROLLER
// ==========================================
router.get('/Account/Login', (req, res) => {
  res.renderPage('account/login', {
    title: 'تسجيل الدخول',
    errors: [],
    email: ''
  });
});

router.post('/Account/Login', (req, res) => {
  const email = (req.body.Email || req.body.email || '').trim().toLowerCase();
  const password = req.body.Password || req.body.password || '';
  const errors = [];

  if (!email) errors.push('برجاء إدخال البريد الإلكتروني');
  if (!password) errors.push('برجاء إدخال كلمة المرور');

  if (errors.length > 0) {
    return res.renderPage('account/login', {
      title: 'تسجيل الدخول',
      errors,
      email
    });
  }

  const user = users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    return res.renderPage('account/login', {
      title: 'تسجيل الدخول',
      errors: ['البريد الإلكتروني أو كلمة المرور غير صحيحة'],
      email
    });
  }

  const role = roles.find((r) => r.id === user.roleId);
  if (!role) {
    return res.renderPage('account/login', {
      title: 'تسجيل الدخول',
      errors: ['Account configuration error'],
      email
    });
  }

  const valid = bcrypt.compareSync(password, user.passwordHash);
  if (!valid) {
    return res.renderPage('account/login', {
      title: 'تسجيل الدخول',
      errors: ['البريد الإلكتروني أو كلمة المرور غير صحيحة'],
      email
    });
  }

  req.session.user = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    roleId: user.roleId,
    roleName: role.name,
    gradeId: user.gradeId
  };

  if (role.name === 'Admin') return res.redirect('/Admin/Dashboard');
  if (role.name === 'Student') return res.redirect('/Student/Dashboard');
  return res.redirect('/');
});

router.get('/Account/Logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/Account/Login');
  });
});

// ==========================================
// STUDENT CONTROLLER
// ==========================================
router.get('/Student/Dashboard', requireStudent, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');

  const gradeId = student.gradeId || 0;
  if (gradeId <= 0) {
    return res.renderPage('student/dashboard', {
      title: 'لوحة الطالب',
      model: {
        student: hydrateUser(student),
        subjects: [],
        books: [],
        grades: [],
        schedule: []
      }
    });
  }

  // Strictly scope dashboard metrics/grades to published Round 1 records
  // for the student's current gradeId and latest active academic year.
  const publishedFirstRound = studentSubjectGrades.filter(
    (g) =>
      g.studentId === student.id &&
      g.gradeId === gradeId &&
      g.round === 1 &&
      g.isPublished === true &&
      isValidAcademicYear(g.year)
  );

  const activeYear = publishedFirstRound
    .map((g) => g.year)
    .sort((a, b) => b - a)[0] || 0;

  const firstRoundGrades = activeYear > 0
    ? publishedFirstRound.filter((g) => g.year === activeYear).map(hydrateGradeRecord)
    : [];

  const studentSubjects = subjects.filter((s) => s.gradeId === gradeId);
  const studentBooks = books.filter((b) => b.gradeId === gradeId).map(hydrateBook);
  const studentSchedule = schedules.filter((s) => s.gradeId === gradeId).map(hydrateSchedule);

  res.renderPage('student/dashboard', {
    title: 'لوحة الطالب',
    model: {
      student: hydrateUser(student),
      subjects: studentSubjects,
      books: studentBooks,
      grades: firstRoundGrades,
      schedule: studentSchedule
    }
  });
});

router.get(['/Student/Subjects', '/Student/MySubjects'], requireStudent, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');
  const studentSubjects = student.gradeId ? subjects.filter((s) => s.gradeId === student.gradeId) : [];
  res.renderPage('student/mySubjects', {
    title: 'المواد الدراسية',
    subjects: studentSubjects
  });
});

router.get('/Student/Books', requireStudent, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');
  const studentBooks = student.gradeId ? books.filter((b) => b.gradeId === student.gradeId).map(hydrateBook) : [];
  res.renderPage('student/books', {
    title: 'كتبي',
    books: studentBooks
  });
});

router.get('/Student/Grades', requireStudent, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');

  const vm = buildStudentGradesData(student, req.query.year);
  res.renderPage('student/grades', {
    title: 'درجاتي',
    ...vm
  });
});

router.get('/Student/MyGrades', requireStudent, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');

  const vm = buildStudentGradesData(student, req.query.year);
  res.renderPage('student/myGrades', {
    title: 'درجاتي',
    grades: vm.firstRoundGrades
  });
});

// ==========================================
// ADMIN CONTROLLER
// ==========================================
router.get('/Admin/Dashboard', requireAdmin, (req, res) => {
  const studentsCount = users.filter((u) => u.roleId === 3).length;
  res.renderPage('admin/dashboard', {
    title: 'لوحة الإدارة',
    stats: {
      studentsCount,
      gradesCount: studentSubjectGrades.length,
      booksCount: books.length,
      subjectsCount: subjects.length
    }
  });
});

router.get('/Admin/AllStudentsGrades', requireAdmin, (req, res) => {
  const rawYear = req.query.year ? Number(req.query.year) : null;
  const rawRound = req.query.round ? Number(req.query.round) : null;
  const rawPublished = String(req.query.published || '').trim().toLowerCase();

  const selectedYear = isValidAcademicYear(rawYear) ? rawYear : null;
  const selectedRound = rawRound === 1 || rawRound === 2 ? rawRound : null;
  const selectedPublished =
    rawPublished === 'published' || rawPublished === 'draft' ? rawPublished : '';

  let filtered = studentSubjectGrades.slice();

  if (selectedYear !== null) {
    filtered = filtered.filter((g) => g.year === selectedYear);
  }
  if (selectedRound !== null) {
    filtered = filtered.filter((g) => g.round === selectedRound);
  }
  if (selectedPublished === 'published') {
    filtered = filtered.filter((g) => g.isPublished === true);
  } else if (selectedPublished === 'draft') {
    filtered = filtered.filter((g) => g.isPublished === false);
  }

  const list = filtered
    .map(hydrateGradeRecord)
    .sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      if (a.round !== b.round) return a.round - b.round;
      if (a.gradeId !== b.gradeId) return a.gradeId - b.gradeId;
      const stuA = a.student ? a.student.fullName : '';
      const stuB = b.student ? b.student.fullName : '';
      const cmpStu = stuA.localeCompare(stuB, 'ar');
      if (cmpStu !== 0) return cmpStu;
      const subA = a.subject ? a.subject.name : '';
      const subB = b.subject ? b.subject.name : '';
      return subA.localeCompare(subB, 'ar');
    });

  const availableYears = buildSelectableYears(studentSubjectGrades.map((g) => g.year));
  const unpublishedRound2Count = studentSubjectGrades.filter(
    (g) => g.round === 2 && !g.isPublished
  ).length;

  res.renderPage('admin/allStudentsGrades', {
    title: 'درجات الطلاب',
    grades: list,
    availableYears,
    gradesList: grades,
    selectedYear,
    selectedRound,
    selectedPublished,
    unpublishedRound2Count
  });
});

router.get('/Admin/AddStudentGrade', requireAdmin, (req, res) => {
  const { students: studentUsers, subjects: hydratedSubjects, academicYears } = getGradeFormDropdowns();
  res.renderPage('admin/addStudentGrade', {
    title: 'إضافة درجة',
    students: studentUsers,
    subjects: hydratedSubjects,
    academicYears,
    errors: [],
    formModel: {
      StudentId: '',
      SubjectId: '',
      Year: NORMALIZED_HISTORICAL_YEAR,
      Round: 1,
      Score: '',
      IsPublished: true
    }
  });
});

router.post('/Admin/AddStudentGrade', requireAdmin, (req, res) => {
  const studentId = Number(req.body.StudentId);
  const subjectId = Number(req.body.SubjectId);
  const year = Number(req.body.Year);
  const round = Number(req.body.Round);
  const scoreRaw = String(req.body.Score ?? '').trim();
  const score = scoreRaw === '' ? NaN : Number(scoreRaw);

  const publishCheckboxSent = req.body.publishImmediately !== undefined;
  const publishRequested =
    req.body.publishImmediately === 'true' ||
    req.body.publishImmediately === 'on' ||
    (Array.isArray(req.body.publishImmediately) && req.body.publishImmediately.includes('true'));

  // Explicit IsPublished logic:
  // If checkbox UI metadata field is present, respect checked/unchecked directly;
  // if invoked programmatically without checkbox field, Round 1 -> true, Round 2 -> false.
  const explicitPublished =
    req.body.publishImmediatelyProvided === 'true'
      ? publishRequested
      : round === 1
        ? (publishCheckboxSent ? publishRequested : true)
        : (publishCheckboxSent ? publishRequested : false);

  const errors = [];
  const student = users.find((u) => u.id === studentId && u.roleId === 3);
  if (!student) {
    errors.push('الطالب المحدد غير موجود.');
  } else if (!student.gradeId || student.gradeId <= 0) {
    errors.push('الطالب ليس مسجلاً على فرقة دراسية صالحة.');
  }

  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) {
    errors.push('المادة الدراسية المحددة غير موجودة.');
  } else if (student && student.gradeId && subject.gradeId !== student.gradeId) {
    errors.push('المادة المختارة لا تتبع الفرقة الدراسية الخاصة بالطالب.');
  }

  if (!isValidAcademicYear(year)) {
    errors.push('يرجى اختيار عام دراسي صحيح (مثل 2025–2026).');
  }

  if (round !== 1 && round !== 2) {
    errors.push('الدور الامتحاني يجب أن يكون الدور الأول أو الدور الثاني.');
  }

  if (subject && (Number.isNaN(score) || score < 0 || score > subject.maxScore)) {
    errors.push(`الدرجة يجب أن تكون بين 0 و ${subject.maxScore}.`);
  } else if (!subject && Number.isNaN(score)) {
    errors.push('يرجى إدخال درجة صالحة.');
  }

  if (
    student &&
    student.gradeId &&
    subject &&
    subject.gradeId === student.gradeId &&
    isValidAcademicYear(year) &&
    (round === 1 || round === 2)
  ) {
    const gradeId = student.gradeId;

    if (round === 2) {
      const hasRound1InSelectedYear = studentSubjectGrades.some(
        (x) => x.studentId === student.id && x.gradeId === gradeId && x.year === year && x.round === 1
      );
      const otherRound1 = studentSubjectGrades
        .filter(
          (x) =>
            x.studentId === student.id &&
            x.gradeId === gradeId &&
            isValidAcademicYear(x.year) &&
            x.year !== year &&
            x.round === 1
        )
        .sort((a, b) => b.year - a.year);

      if (!hasRound1InSelectedYear && otherRound1.length > 0) {
        const cohortYear = otherRound1[0].year;
        errors.push(
          `نتائج الدور الأول لهذا الطالب في هذه الفرقة مسجلة للعام الدراسي ${formatAcademicYear(cohortYear)}. يجب اختيار نفس العام الدراسي للدور الثاني.`
        );
      }
    }

    const duplicateExists = studentSubjectGrades.some(
      (x) =>
        x.studentId === student.id &&
        x.subjectId === subject.id &&
        x.gradeId === gradeId &&
        x.year === year &&
        x.round === round
    );

    if (duplicateExists) {
      errors.push(
        `توجد درجة مسجلة بالفعل للطالب في مادة (${subject.name}) للعام ${formatAcademicYear(year)} (${formatRound(round)}). استخدم التعديل بدلاً من الإضافة.`
      );
    }
  }

  if (errors.length > 0) {
    const { students: studentUsers, subjects: hydratedSubjects, academicYears } = getGradeFormDropdowns();
    return res.status(400).renderPage('admin/addStudentGrade', {
      title: 'إضافة درجة',
      students: studentUsers,
      subjects: hydratedSubjects,
      academicYears,
      errors,
      formModel: {
        StudentId: Number.isNaN(studentId) ? '' : studentId,
        SubjectId: Number.isNaN(subjectId) ? '' : subjectId,
        Year: isValidAcademicYear(year) ? year : NORMALIZED_HISTORICAL_YEAR,
        Round: round === 2 ? 2 : 1,
        Score: scoreRaw,
        IsPublished: explicitPublished
      }
    });
  }

  studentSubjectGrades.push({
    id: getNextGradeRecordId(),
    studentId: student.id,
    subjectId: subject.id,
    gradeId: student.gradeId,
    score,
    year,
    round,
    isPublished: explicitPublished
  });

  setFlash(
    req,
    'success',
    `تم حفظ درجة (${subject.name}) للطالب (${student.fullName}) - ${formatRound(round)} (${formatAcademicYear(year)}).`
  );
  res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year, round })}`);
});

router.post('/Admin/TogglePublish', requireAdmin, (req, res) => {
  const id = Number(req.body.id);
  const year = req.body.year ? Number(req.body.year) : null;
  const round = req.body.round ? Number(req.body.round) : null;
  const published = String(req.body.published || '').trim().toLowerCase();

  const grade = studentSubjectGrades.find((g) => g.id === id);
  if (!grade) {
    setFlash(req, 'error', 'السجل المطلوب غير موجود.');
    return res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year, round, published })}`);
  }

  grade.isPublished = !grade.isPublished;
  const stu = users.find((u) => u.id === grade.studentId);
  const sub = subjects.find((s) => s.id === grade.subjectId);

  setFlash(
    req,
    'success',
    grade.isPublished
      ? `تم نشر نتيجة (${sub ? sub.name : ''}) للطالب (${stu ? stu.fullName : ''}).`
      : `تم إخفاء نتيجة (${sub ? sub.name : ''}) للطالب (${stu ? stu.fullName : ''}) كمسودة.`
  );
  res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year, round, published })}`);
});

router.post('/Admin/PublishSecondRound', requireAdmin, (req, res) => {
  const year = Number(req.body.year);
  const gradeId = req.body.gradeId ? Number(req.body.gradeId) : null;

  if (!isValidAcademicYear(year)) {
    setFlash(req, 'error', 'يرجى تحديد عام دراسي صحيح قبل النشر.');
    return res.redirect('/Admin/AllStudentsGrades');
  }

  const drafts = studentSubjectGrades.filter(
    (g) =>
      g.round === 2 &&
      g.year === year &&
      !g.isPublished &&
      (!gradeId || g.gradeId === gradeId)
  );

  if (drafts.length === 0) {
    setFlash(req, 'error', `لا توجد نتائج دور ثانٍ غير منشورة للعام الدراسي ${formatAcademicYear(year)}.`);
    return res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year, round: 2 })}`);
  }

  for (const item of drafts) {
    item.isPublished = true;
  }

  setFlash(req, 'success', `تم نشر ${drafts.length} نتيجة للدور الثاني للعام الدراسي ${formatAcademicYear(year)}.`);
  res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year, round: 2 })}`);
});

router.get('/Admin/UploadBook', requireAdmin, (req, res) => {
  res.renderPage('admin/uploadBook', {
    title: 'رفع كتاب',
    grades,
    subjects
  });
});

router.post('/Admin/UploadBook', requireAdmin, upload.single('file'), (req, res) => {
  const title = (req.body.title || '').trim();
  const gradeId = Number(req.body.gradeId) || 1;
  const subjectId = Number(req.body.subjectId) || 1;

  if (!req.file || !title) {
    setFlash(req, 'error', 'يرجى إدخال اسم الكتاب واختيار ملف PDF.');
    return res.redirect('/Admin/UploadBook');
  }

  const safeName = `${Date.now()}-${path.basename(req.file.originalname)}`;
  uploadedFiles.set(safeName, {
    buffer: req.file.buffer,
    mimetype: req.file.mimetype,
    originalname: req.file.originalname
  });

  books.push({
    id: getNextBookId(),
    title,
    filePath: `/books/${safeName}`,
    subjectId,
    gradeId
  });

  setFlash(req, 'success', 'تم رفع الكتاب بنجاح.');
  res.redirect('/Books/Index');
});

// ==========================================
// STUDENTS CONTROLLER
// ==========================================
router.get(['/Students', '/Students/Index'], requireAdmin, (req, res) => {
  const studentsList = users
    .filter((u) => u.roleId === 3)
    .map(hydrateUser);
  res.renderPage('students/index', {
    title: 'إدارة الطلاب',
    students: studentsList
  });
});

router.get('/Students/Create', requireAdmin, (req, res) => {
  res.renderPage('students/create', {
    title: 'إضافة طالب',
    student: { fullName: '', code: '', nationalId: '', email: '', roleId: 3, gradeId: 1 },
    errors: {},
    roles,
    grades
  });
});

router.post('/Students/Create', requireAdmin, (req, res) => {
  const fullName = (req.body.FullName || '').trim();
  const code = (req.body.Code || '').trim();
  const nationalId = (req.body.NationalId || '').trim();
  const email = (req.body.Email || '').trim();
  const password = req.body.PasswordHash || '';
  const roleId = Number(req.body.RoleId) || 3;
  const gradeId = Number(req.body.GradeId) || 1;

  const errors = {};
  if (!fullName) errors.FullName = 'الاسم الكامل مطلوب';
  if (!code) errors.Code = 'الكود مطلوب';
  if (!nationalId) errors.NationalId = 'الرقم القومي مطلوب';
  if (!email) errors.Email = 'البريد الإلكتروني مطلوب';
  if (!password.trim()) errors.PasswordHash = 'كلمة المرور مطلوبة';

  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    errors.Email = 'البريد الإلكتروني مستخدم بالفعل';
  }
  if (users.some((u) => u.code === code)) {
    errors.Code = 'الكود مستخدم بالفعل';
  }

  if (Object.keys(errors).length > 0) {
    return res.renderPage('students/create', {
      title: 'إضافة طالب',
      student: { fullName, code, nationalId, email, roleId, gradeId },
      errors,
      roles,
      grades
    });
  }

  users.push({
    id: getNextUserId(),
    code,
    fullName,
    nationalId,
    email,
    passwordHash: bcrypt.hashSync(password, 10),
    roleId,
    gradeId
  });

  res.redirect('/Students/Index');
});

router.get('/Students/Edit/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const student = users.find((u) => u.id === id);
  if (!student) return res.status(404).send('Student not found');

  res.renderPage('students/edit', {
    title: 'تعديل بيانات الطالب',
    student,
    errors: {},
    roles,
    grades
  });
});

router.post('/Students/Edit/:id?', requireAdmin, (req, res) => {
  const id = Number(req.params.id || req.body.Id);
  const existing = users.find((u) => u.id === id);
  if (!existing) return res.status(404).send('Student not found');

  existing.fullName = (req.body.FullName || existing.fullName).trim();
  existing.code = (req.body.Code || existing.code).trim();
  existing.email = (req.body.Email || existing.email).trim();
  existing.nationalId = (req.body.NationalId || existing.nationalId).trim();
  existing.roleId = Number(req.body.RoleId) || existing.roleId;
  existing.gradeId = Number(req.body.GradeId) || existing.gradeId;

  if (req.body.PasswordHash && req.body.PasswordHash.trim() !== '') {
    existing.passwordHash = bcrypt.hashSync(req.body.PasswordHash, 10);
  }

  res.redirect('/Students/Index');
});

router.get('/Students/Delete/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) return res.status(404).send('Student not found');
  users.splice(idx, 1);
  res.redirect('/Students/Index');
});

// ==========================================
// GRADES CONTROLLER
// ==========================================
router.get(['/Grades', '/Grades/Index'], requireAdmin, (req, res) => {
  res.redirect('/Admin/AllStudentsGrades');
});

router.get('/Grades/EditStudentGrade/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const gradeRecord = studentSubjectGrades.find((g) => g.id === id);
  if (!gradeRecord) return res.status(404).send('Grade not found');

  const { students: studentUsers, subjects: hydratedSubjects, academicYears } = getGradeFormDropdowns();
  res.renderPage('grades/editStudentGrade', {
    title: 'تعديل درجة',
    gradeRecord,
    students: studentUsers,
    subjects: hydratedSubjects,
    academicYears,
    errors: []
  });
});

router.post('/Grades/EditStudentGrade/:id?', requireAdmin, (req, res) => {
  const id = Number(req.params.id || req.body.Id);
  const gradeRecord = studentSubjectGrades.find((g) => g.id === id);
  if (!gradeRecord) return res.status(404).send('Grade not found');

  const studentId = Number(req.body.StudentId);
  const subjectId = Number(req.body.SubjectId);
  const year = Number(req.body.Year);
  const round = Number(req.body.Round);
  const scoreRaw = String(req.body.Score ?? '').trim();
  const score = scoreRaw === '' ? NaN : Number(scoreRaw);

  const isPublishedChecked =
    req.body.IsPublished === 'true' ||
    req.body.IsPublished === 'on' ||
    (Array.isArray(req.body.IsPublished) && req.body.IsPublished.includes('true'));

  const isPublished =
    req.body.isPublishedProvided === 'true'
      ? isPublishedChecked
      : req.body.IsPublished !== undefined
        ? isPublishedChecked
        : gradeRecord.isPublished;

  const errors = [];
  const student = users.find((u) => u.id === studentId && u.roleId === 3);
  if (!student) {
    errors.push('الطالب المحدد غير موجود.');
  } else if (!student.gradeId || student.gradeId <= 0) {
    errors.push('الطالب ليس مسجلاً على فرقة دراسية صالحة.');
  }

  const subject = subjects.find((s) => s.id === subjectId);
  if (!subject) {
    errors.push('المادة المحددة غير موجودة.');
  } else if (student && student.gradeId && subject.gradeId !== student.gradeId) {
    errors.push('المادة المختارة لا تتبع الفرقة الدراسية الخاصة بالطالب.');
  }

  if (!isValidAcademicYear(year)) {
    errors.push('يرجى اختيار عام دراسي صحيح.');
  }

  if (round !== 1 && round !== 2) {
    errors.push('الدور الامتحاني غير صحيح.');
  }

  if (subject && (Number.isNaN(score) || score < 0 || score > subject.maxScore)) {
    errors.push(`الدرجة يجب أن تكون بين 0 و ${subject.maxScore}.`);
  } else if (!subject && Number.isNaN(score)) {
    errors.push('يرجى إدخال درجة صالحة.');
  }

  if (
    student &&
    student.gradeId &&
    subject &&
    subject.gradeId === student.gradeId &&
    isValidAcademicYear(year) &&
    (round === 1 || round === 2)
  ) {
    const targetGradeId = student.gradeId;

    if (round === 2) {
      const hasRound1InSelectedYear = studentSubjectGrades.some(
        (x) =>
          x.id !== id &&
          x.studentId === student.id &&
          x.gradeId === targetGradeId &&
          x.year === year &&
          x.round === 1
      );
      const otherRound1 = studentSubjectGrades
        .filter(
          (x) =>
            x.id !== id &&
            x.studentId === student.id &&
            x.gradeId === targetGradeId &&
            isValidAcademicYear(x.year) &&
            x.year !== year &&
            x.round === 1
        )
        .sort((a, b) => b.year - a.year);

      if (!hasRound1InSelectedYear && otherRound1.length > 0) {
        const cohortYear = otherRound1[0].year;
        errors.push(
          `نتائج الدور الأول لهذا الطالب في هذه الفرقة للعام ${formatAcademicYear(cohortYear)}. يجب اختيار نفس العام الدراسي للدور الثاني.`
        );
      }
    }

    const conflictingRecordExists = studentSubjectGrades.some(
      (x) =>
        x.id !== id &&
        x.studentId === student.id &&
        x.subjectId === subject.id &&
        x.gradeId === targetGradeId &&
        x.year === year &&
        x.round === round
    );

    if (conflictingRecordExists) {
      errors.push(
        `لا يمكن حفظ التعديل لأن هناك سجلاً آخر مسجلاً لنفس الطالب ومادة (${subject.name}) في ${formatRound(round)} للعام ${formatAcademicYear(year)}.`
      );
    }
  }

  if (errors.length > 0) {
    const { students: studentUsers, subjects: hydratedSubjects, academicYears } = getGradeFormDropdowns();
    return res.status(400).renderPage('grades/editStudentGrade', {
      title: 'تعديل درجة',
      gradeRecord: {
        id,
        studentId: Number.isNaN(studentId) ? gradeRecord.studentId : studentId,
        subjectId: Number.isNaN(subjectId) ? gradeRecord.subjectId : subjectId,
        gradeId: student && student.gradeId ? student.gradeId : gradeRecord.gradeId,
        year: isValidAcademicYear(year) ? year : gradeRecord.year,
        round: round === 2 ? 2 : 1,
        score: scoreRaw,
        isPublished
      },
      students: studentUsers,
      subjects: hydratedSubjects,
      academicYears,
      errors
    });
  }

  gradeRecord.studentId = student.id;
  gradeRecord.subjectId = subject.id;
  gradeRecord.gradeId = student.gradeId;
  gradeRecord.year = year;
  gradeRecord.round = round;
  gradeRecord.score = score;
  gradeRecord.isPublished = isPublished;

  setFlash(req, 'success', 'تم تعديل الدرجة بنجاح.');
  res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year: gradeRecord.year, round: gradeRecord.round })}`);
});

router.post('/Grades/Delete/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const idx = studentSubjectGrades.findIndex((g) => g.id === id);
  if (idx === -1) {
    return res.status(404).send('Grade not found');
  }
  const removed = studentSubjectGrades[idx];
  const deletedYear = isValidAcademicYear(removed.year) ? removed.year : null;
  const deletedRound = removed.round;
  studentSubjectGrades.splice(idx, 1);

  setFlash(req, 'success', 'تم حذف الدرجة بنجاح.');
  res.redirect(`/Admin/AllStudentsGrades${buildAdminGradesQueryString({ year: deletedYear, round: deletedRound })}`);
});

router.get('/Grades/Delete/:id', requireAdmin, (req, res) => {
  res.redirect('/Admin/AllStudentsGrades');
});

// ==========================================
// BOOKS CONTROLLER
// ==========================================
router.get(['/Books', '/Books/Index'], requireAdmin, (req, res) => {
  const list = books.map(hydrateBook);
  res.renderPage('books/index', {
    title: 'إدارة الكتب',
    books: list
  });
});

router.get('/Books/Create', requireAdmin, (req, res) => {
  res.redirect('/Admin/UploadBook');
});

// ==========================================
// IMPORT CONTROLLER (Excel .xlsx - Two-Stage Preview + Conflict Resolution)
// ==========================================
router.get(['/Import', '/Import/Index'], requireAdmin, (req, res) => {
  const availableYears = buildSelectableYears(studentSubjectGrades.map((g) => g.year));
  res.renderPage('import/index', {
    title: 'استيراد الدرجات',
    availableYears,
    selectedYear: NORMALIZED_HISTORICAL_YEAR,
    selectedRound: 1,
    hasPreview: false,
    importToken: '',
    totalValidRows: 0,
    newRecordsCount: 0,
    updateRecordsCount: 0,
    uniqueRows: [],
    duplicateGroups: [],
    errors: []
  });
});

router.post('/Import/ImportGrades', requireAdmin, upload.single('file'), (req, res) => {
  const academicYear = Number(req.body.academicYear);
  const round = Number(req.body.round);
  const availableYears = buildSelectableYears(studentSubjectGrades.map((g) => g.year));

  const baseVm = {
    title: 'استيراد الدرجات',
    availableYears,
    selectedYear: isValidAcademicYear(academicYear) ? academicYear : null,
    selectedRound: round === 1 || round === 2 ? round : 1,
    hasPreview: false,
    importToken: '',
    totalValidRows: 0,
    newRecordsCount: 0,
    updateRecordsCount: 0,
    uniqueRows: [],
    duplicateGroups: [],
    errors: []
  };

  if (!isValidAcademicYear(academicYear)) {
    baseVm.errors.push('يرجى اختيار العام الدراسي بشكل صريح وصحيح قبل استيراد الملف.');
    return res.status(400).renderPage('import/index', baseVm);
  }

  if (round !== 1 && round !== 2) {
    baseVm.errors.push('يرجى تحديد الدور الامتحاني (الدور الأول أو الدور الثاني).');
    return res.status(400).renderPage('import/index', baseVm);
  }

  if (!req.file || req.file.size === 0) {
    baseVm.errors.push('لم يتم اختيار ملف.');
    return res.status(400).renderPage('import/index', baseVm);
  }

  if (path.extname(req.file.originalname).toLowerCase() !== '.xlsx') {
    baseVm.errors.push('يرجى رفع ملف Excel بصيغة .xlsx.');
    return res.status(400).renderPage('import/index', baseVm);
  }

  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheetName];
    if (!sheet) {
      baseVm.errors.push('الملف لا يحتوي على بيانات.');
      return res.status(400).renderPage('import/index', baseVm);
    }

    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (rows.length <= 1) {
      baseVm.errors.push('الملف لا يحتوي على بيانات.');
      return res.status(400).renderPage('import/index', baseVm);
    }

    const studentsByCode = new Map();
    for (const u of users) {
      if (u.roleId === 3 && u.code && u.code.trim()) {
        studentsByCode.set(u.code.trim().toLowerCase(), u);
      }
    }

    const existingMap = new Map();
    for (const g of studentSubjectGrades) {
      if (g.year === academicYear && g.round === round) {
        existingMap.set(
          buildGradeConflictKey(g.studentId, g.subjectId, g.gradeId, g.year, g.round),
          g.score
        );
      }
    }

    const round1Map = new Map();
    const round1CurrentYearSet = new Set();
    const round1OtherYearMap = new Map();

    if (round === 2) {
      for (const r1 of studentSubjectGrades) {
        if (r1.round === 1 && isValidAcademicYear(r1.year)) {
          const stuGradeKey = `${r1.studentId}_${r1.gradeId}`;
          if (r1.year === academicYear) {
            round1Map.set(`${r1.studentId}_${r1.subjectId}_${r1.gradeId}`, r1.score);
            round1CurrentYearSet.add(stuGradeKey);
          } else if (!round1OtherYearMap.has(stuGradeKey)) {
            round1OtherYearMap.set(stuGradeKey, r1.year);
          }
        }
      }
    }

    const parsedRows = [];

    for (let i = 1; i < rows.length; i++) {
      const rowNum = i + 1;
      const studentCodeText = String(rows[i][0] ?? '').trim();
      const subjectName = String(rows[i][1] ?? '').trim();
      const scoreText = String(rows[i][2] ?? '').trim();

      if (!studentCodeText && !subjectName && !scoreText) continue;

      if (!studentCodeText) {
        baseVm.errors.push(`الصف ${rowNum}: كود الطالب فارغ.`);
        continue;
      }
      if (!subjectName) {
        baseVm.errors.push(`الصف ${rowNum}: اسم المادة فارغ.`);
        continue;
      }

      const parsedScore = scoreText === '' ? NaN : Number(scoreText);
      const score = Number.isNaN(parsedScore) ? 0 : parsedScore;

      const student = studentsByCode.get(studentCodeText.toLowerCase());
      if (!student) {
        baseVm.errors.push(`الصف ${rowNum}: الطالب بالكود (${studentCodeText}) غير موجود.`);
        continue;
      }

      if (!student.gradeId || student.gradeId <= 0) {
        baseVm.errors.push(`الصف ${rowNum}: الطالب (${student.fullName}) ليس له فرقة دراسية.`);
        continue;
      }

      const gradeId = student.gradeId;
      const subject = subjects.find(
        (s) => s.gradeId === gradeId && s.name.trim().toLowerCase() === subjectName.toLowerCase()
      );
      if (!subject) {
        baseVm.errors.push(`الصف ${rowNum}: المادة (${subjectName}) غير موجودة للفرقة رقم (${gradeId}).`);
        continue;
      }

      if (score < 0 || score > subject.maxScore) {
        baseVm.errors.push(`الصف ${rowNum}: درجة مادة (${subject.name}) يجب أن تكون بين 0 و ${subject.maxScore}.`);
        continue;
      }

      const stuGradeKey = `${student.id}_${gradeId}`;
      if (
        round === 2 &&
        !round1CurrentYearSet.has(stuGradeKey) &&
        round1OtherYearMap.has(stuGradeKey)
      ) {
        const cohortYear = round1OtherYearMap.get(stuGradeKey);
        baseVm.errors.push(
          `الصف ${rowNum}: الطالب (${student.fullName}) مسجل في الدور الأول للعام ${formatAcademicYear(cohortYear)} وليس للعام ${formatAcademicYear(academicYear)}.`
        );
        continue;
      }

      const conflictKey = buildGradeConflictKey(student.id, subject.id, gradeId, academicYear, round);
      const gradeObj = grades.find((g) => g.id === gradeId);

      parsedRows.push({
        rowNumber: rowNum,
        studentId: student.id,
        studentCode: student.code,
        studentName: student.fullName,
        gradeId,
        gradeName: gradeObj ? gradeObj.name : `الفرقة ${gradeId}`,
        subjectId: subject.id,
        subjectName: subject.name,
        maxScore: subject.maxScore,
        score,
        existingSameRoundScore: existingMap.has(conflictKey) ? existingMap.get(conflictKey) : null,
        existingRound1Score:
          round === 2 && round1Map.has(`${student.id}_${subject.id}_${gradeId}`)
            ? round1Map.get(`${student.id}_${subject.id}_${gradeId}`)
            : null,
        conflictKey
      });
    }

    const grouped = new Map();
    for (const row of parsedRows) {
      if (!grouped.has(row.conflictKey)) {
        grouped.set(row.conflictKey, []);
      }
      grouped.get(row.conflictKey).push(row);
    }

    const uniqueRows = [];
    const duplicateGroups = [];

    for (const [key, items] of grouped.entries()) {
      items.sort((a, b) => a.rowNumber - b.rowNumber);
      if (items.length === 1) {
        uniqueRows.push(items[0]);
      } else {
        const first = items[0];
        duplicateGroups.push({
          conflictKey: key,
          studentCode: first.studentCode,
          studentName: first.studentName,
          subjectName: first.subjectName,
          gradeName: first.gradeName,
          existingSameRoundScore: first.existingSameRoundScore,
          conflictingRows: items,
          selectedRowNumber: null
        });
      }
    }

    baseVm.totalValidRows = parsedRows.length;
    baseVm.newRecordsCount = uniqueRows.filter((r) => r.existingSameRoundScore === null).length;
    baseVm.updateRecordsCount = uniqueRows.filter((r) => r.existingSameRoundScore !== null).length;
    baseVm.uniqueRows = uniqueRows;
    baseVm.duplicateGroups = duplicateGroups;

    if (uniqueRows.length === 0 && duplicateGroups.length === 0) {
      baseVm.hasPreview = false;
      return res.status(400).renderPage('import/index', baseVm);
    }

    const token = crypto.randomBytes(16).toString('hex');
    if (!req.session.pendingImports) {
      req.session.pendingImports = {};
    }
    req.session.pendingImports[token] = {
      academicYear,
      round,
      uniqueRows,
      duplicateGroups
    };

    baseVm.importToken = token;
    baseVm.hasPreview = true;
    return res.renderPage('import/index', baseVm);
  } catch (err) {
    baseVm.errors.push(`حدث خطأ أثناء قراءة الملف: ${err.message}`);
    return res.status(500).renderPage('import/index', baseVm);
  }
});

router.post('/Import/ConfirmImport', requireAdmin, (req, res) => {
  const importToken = String(req.body.importToken || '').trim();
  const availableYears = buildSelectableYears(studentSubjectGrades.map((g) => g.year));

  if (!importToken || !req.session.pendingImports || !req.session.pendingImports[importToken]) {
    setFlash(req, 'error', 'انتهت صلاحية جلسة الاستيراد أو تعذر العثور على بيانات المعاينة. يرجى إعادة رفع ملف Excel.');
    return res.redirect('/Import/Index');
  }

  const payload = req.session.pendingImports[importToken];
  const rawResolutions = req.body.resolutions && typeof req.body.resolutions === 'object' ? req.body.resolutions : {};

  const resolvedRows = [...payload.uniqueRows];
  let hasUnresolvedConflict = false;

  for (const grp of payload.duplicateGroups) {
    const rawVal = rawResolutions[grp.conflictKey];
    if (rawVal === undefined || rawVal === '') {
      hasUnresolvedConflict = true;
      grp.selectedRowNumber = null;
      continue;
    }

    const selectedRow = Number(rawVal);
    if (Number.isNaN(selectedRow)) {
      hasUnresolvedConflict = true;
      grp.selectedRowNumber = null;
      continue;
    }

    grp.selectedRowNumber = selectedRow;
    if (selectedRow === 0) {
      // Admin explicitly chose to skip this duplicate group
      continue;
    }

    const chosen = grp.conflictingRows.find((r) => r.rowNumber === selectedRow);
    if (!chosen) {
      hasUnresolvedConflict = true;
      grp.selectedRowNumber = null;
      continue;
    }

    resolvedRows.push(chosen);
  }

  if (hasUnresolvedConflict) {
    return res.status(400).renderPage('import/index', {
      title: 'استيراد الدرجات',
      availableYears,
      selectedYear: payload.academicYear,
      selectedRound: payload.round,
      hasPreview: true,
      importToken,
      totalValidRows:
        payload.uniqueRows.length +
        payload.duplicateGroups.reduce((acc, g) => acc + g.conflictingRows.length, 0),
      newRecordsCount: payload.uniqueRows.filter((r) => r.existingSameRoundScore === null).length,
      updateRecordsCount: payload.uniqueRows.filter((r) => r.existingSameRoundScore !== null).length,
      uniqueRows: payload.uniqueRows,
      duplicateGroups: payload.duplicateGroups,
      errors: [
        'يوجد تكرارات داخل ملف Excel. يرجى اختيار الصف المطلوب اعتماده (أو تخطي المادة) لكل حالة تكرار، أو تصحيح الملف وإعادة رفعه.'
      ]
    });
  }

  if (resolvedRows.length === 0) {
    delete req.session.pendingImports[importToken];
    setFlash(req, 'error', 'لم يتم حفظ أي سجلات لأن جميع الصفوف تم تخطيها.');
    return res.redirect('/Import/Index');
  }

  let insertedCount = 0;
  let updatedCount = 0;

  for (const row of resolvedRows) {
    const existing = studentSubjectGrades.find(
      (g) =>
        g.studentId === row.studentId &&
        g.subjectId === row.subjectId &&
        g.gradeId === row.gradeId &&
        g.year === payload.academicYear &&
        g.round === payload.round
    );

    if (existing) {
      existing.score = row.score;
      existing.isPublished = payload.round === 1 ? true : existing.isPublished;
      updatedCount++;
    } else {
      studentSubjectGrades.push({
        id: getNextGradeRecordId(),
        studentId: row.studentId,
        subjectId: row.subjectId,
        gradeId: row.gradeId,
        score: row.score,
        year: payload.academicYear,
        round: payload.round,
        isPublished: payload.round === 1
      });
      insertedCount++;
    }
  }

  delete req.session.pendingImports[importToken];

  const statusNote =
    payload.round === 2
      ? ' (محفوظة كمسودة غير منشورة للطلاب حتى يتم نشرها)'
      : ' (منشورة للطلاب)';

  setFlash(
    req,
    'success',
    `تم اعتماد استيراد ${formatRound(payload.round)} للعام ${formatAcademicYear(payload.academicYear)}: إضافة ${insertedCount} وتحديث ${updatedCount}${statusNote}.`
  );

  res.redirect(
    `/Admin/AllStudentsGrades${buildAdminGradesQueryString({
      year: payload.academicYear,
      round: payload.round
    })}`
  );
});

// ==========================================
// STUBBED UNMIGRATED ROUTES (Section 1.5 Rule 4)
// ==========================================
router.all('/Subjects*', (req, res) => {
  res.status(501).json({ error: 'Not yet migrated' });
});

export default router;
