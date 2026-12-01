import express from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import * as XLSX from 'xlsx';
import path from 'path';
import {
  roles,
  grades,
  subjects,
  users,
  books,
  schedules,
  studentSubjectGrades,
  uploadedFiles,
  getNextUserId,
  getNextBookId,
  getNextGradeRecordId,
  hydrateUser,
  hydrateGradeRecord,
  hydrateSchedule,
  hydrateBook
} from '../data/store.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/Account/Login');
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/Account/Login');
  }
  if (req.session.user.roleName !== 'Admin') {
    return res.status(403).send('غير مصرح لك بالوصول إلى هذه الصفحة');
  }
  next();
}

function setFlash(req, type, message) {
  req.session.flash = { type, message };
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
router.get('/Student/Dashboard', requireLogin, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');

  const studentSubjects = subjects.filter((s) => s.gradeId === student.gradeId);
  const studentBooks = books.filter((b) => b.gradeId === student.gradeId).map(hydrateBook);
  const studentGrades = studentSubjectGrades
    .filter((g) => g.studentId === student.id)
    .map(hydrateGradeRecord);
  const studentSchedule = schedules
    .filter((s) => s.gradeId === student.gradeId)
    .map(hydrateSchedule);

  res.renderPage('student/dashboard', {
    title: 'لوحة الطالب',
    model: {
      student: hydrateUser(student),
      subjects: studentSubjects,
      books: studentBooks,
      grades: studentGrades,
      schedule: studentSchedule
    }
  });
});

router.get(['/Student/Subjects', '/Student/MySubjects'], requireLogin, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');
  const studentSubjects = subjects.filter((s) => s.gradeId === student.gradeId);
  res.renderPage('student/mySubjects', {
    title: 'المواد الدراسية',
    subjects: studentSubjects
  });
});

router.get('/Student/Books', requireLogin, (req, res) => {
  const student = users.find((u) => u.id === req.session.user.id);
  if (!student) return res.redirect('/Account/Login');
  const studentBooks = books.filter((b) => b.gradeId === student.gradeId).map(hydrateBook);
  res.renderPage('student/books', {
    title: 'كتبي',
    books: studentBooks
  });
});

router.get('/Student/Grades', requireLogin, (req, res) => {
  const studentGrades = studentSubjectGrades
    .filter((g) => g.studentId === req.session.user.id)
    .map(hydrateGradeRecord);
  res.renderPage('student/grades', {
    title: 'درجاتي',
    grades: studentGrades
  });
});

router.get('/Student/MyGrades', requireLogin, (req, res) => {
  const studentGrades = studentSubjectGrades
    .filter((g) => g.studentId === req.session.user.id)
    .map(hydrateGradeRecord);
  res.renderPage('student/myGrades', {
    title: 'درجاتي',
    grades: studentGrades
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
  const list = studentSubjectGrades.map(hydrateGradeRecord);
  res.renderPage('admin/allStudentsGrades', {
    title: 'درجات الطلاب',
    grades: list
  });
});

router.get('/Admin/AddStudentGrade', requireAdmin, (req, res) => {
  const studentUsers = users.filter((u) => u.roleId === 3);
  res.renderPage('admin/addStudentGrade', {
    title: 'إضافة درجة',
    students: studentUsers,
    subjects
  });
});

router.post('/Admin/AddStudentGrade', requireAdmin, (req, res) => {
  const studentId = Number(req.body.StudentId);
  const subjectId = Number(req.body.SubjectId);
  const score = Number(req.body.Score);

  const student = users.find((u) => u.id === studentId);
  const subject = subjects.find((s) => s.id === subjectId);

  if (student && subject && !Number.isNaN(score)) {
    studentSubjectGrades.push({
      id: getNextGradeRecordId(),
      studentId,
      subjectId,
      gradeId: student.gradeId || subject.gradeId,
      score,
      year: new Date().getFullYear()
    });
    setFlash(req, 'success', 'تم إضافة الدرجة بنجاح.');
  } else {
    setFlash(req, 'error', 'بيانات غير صالحة.');
  }

  res.redirect('/Admin/AllStudentsGrades');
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

  res.renderPage('grades/editStudentGrade', {
    title: 'تعديل درجة',
    gradeRecord,
    students: users.filter((u) => u.roleId === 3),
    subjects
  });
});

router.post('/Grades/EditStudentGrade/:id?', requireAdmin, (req, res) => {
  const id = Number(req.params.id || req.body.Id);
  const gradeRecord = studentSubjectGrades.find((g) => g.id === id);
  if (!gradeRecord) return res.status(404).send('Grade not found');

  gradeRecord.studentId = Number(req.body.StudentId) || gradeRecord.studentId;
  gradeRecord.subjectId = Number(req.body.SubjectId) || gradeRecord.subjectId;
  gradeRecord.score = Number(req.body.Score);

  setFlash(req, 'success', 'تم تعديل الدرجة بنجاح');
  res.redirect('/Admin/AllStudentsGrades');
});

router.get('/Grades/Delete/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const idx = studentSubjectGrades.findIndex((g) => g.id === id);
  if (idx !== -1) {
    studentSubjectGrades.splice(idx, 1);
    setFlash(req, 'success', 'تم حذف الدرجة بنجاح');
  }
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
// IMPORT CONTROLLER (Excel .xlsx)
// ==========================================
router.get(['/Import', '/Import/Index'], requireAdmin, (req, res) => {
  res.renderPage('import/index', {
    title: 'استيراد الدرجات'
  });
});

router.post('/Import/ImportGrades', requireAdmin, upload.single('file'), (req, res) => {
  try {
    if (!req.file || req.file.size === 0) {
      setFlash(req, 'error', 'لم يتم اختيار ملف.');
      return res.redirect('/Import/Index');
    }

    if (path.extname(req.file.originalname).toLowerCase() !== '.xlsx') {
      setFlash(req, 'error', 'يرجى رفع ملف Excel بصيغة .xlsx');
      return res.redirect('/Import/Index');
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheetName];
    if (!sheet) {
      setFlash(req, 'error', 'الملف لا يحتوي على بيانات.');
      return res.redirect('/Import/Index');
    }

    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (rows.length <= 1) {
      setFlash(req, 'error', 'الملف لا يحتوي على بيانات.');
      return res.redirect('/Import/Index');
    }

    let importedCount = 0;
    const errors = [];

    for (let i = 1; i < rows.length; i++) {
      const rowNum = i + 1;
      const studentCode = String(rows[i][0] ?? '').trim();
      const subjectName = String(rows[i][1] ?? '').trim();
      const scoreText = String(rows[i][2] ?? '').trim();

      if (!studentCode && !subjectName && !scoreText) continue;

      if (!studentCode) {
        errors.push(`الصف ${rowNum}: كود الطالب فارغ.`);
        continue;
      }
      if (!subjectName) {
        errors.push(`الصف ${rowNum}: اسم المادة فارغ.`);
        continue;
      }

      const parsed = Number(scoreText);
      const score = Number.isNaN(parsed) ? 0 : parsed;

      const student = users.find((u) => u.code === studentCode);
      if (!student) {
        errors.push(`الصف ${rowNum}: الطالب بالكود (${studentCode}) غير موجود.`);
        continue;
      }

      if (!student.gradeId || student.gradeId <= 0) {
        errors.push(`الصف ${rowNum}: الطالب (${student.fullName}) ليس له GradeId.`);
        continue;
      }

      const subject = subjects.find(
        (s) => s.gradeId === student.gradeId && s.name.trim() === subjectName
      );
      if (!subject) {
        errors.push(`الصف ${rowNum}: المادة (${subjectName}) غير موجودة للصف رقم (${student.gradeId}).`);
        continue;
      }

      if (score > subject.maxScore) {
        errors.push(
          `الصف ${rowNum}: درجة مادة (${subject.name}) يجب أن تكون اقل من او تساوى ${subject.maxScore}.`
        );
        continue;
      }

      const existingGrade = studentSubjectGrades.find(
        (x) => x.studentId === student.id && x.subjectId === subject.id && x.gradeId === student.gradeId
      );

      if (!existingGrade) {
        studentSubjectGrades.push({
          id: getNextGradeRecordId(),
          studentId: student.id,
          subjectId: subject.id,
          gradeId: student.gradeId,
          score,
          year: new Date().getFullYear()
        });
      } else {
        existingGrade.score = score;
      }

      importedCount++;
    }

    if (errors.length > 0) {
      const msg = `تم استيراد ${importedCount} سجل بنجاح.<br><br><strong>الأخطاء:</strong><br>${errors
        .map((e) => `• ${e}`)
        .join('<br>')}`;
      setFlash(req, 'error', msg);
    } else {
      setFlash(req, 'success', `تم استيراد ${importedCount} درجة بنجاح.`);
    }
  } catch (err) {
    setFlash(req, 'error', `حدث خطأ أثناء استيراد الملف: ${err.message}`);
  }

  res.redirect('/Admin/AllStudentsGrades');
});

// ==========================================
// STUBBED UNMIGRATED ROUTES (Section 1.5 Rule 4)
// ==========================================
router.all('/Subjects*', (req, res) => {
  res.status(501).json({ error: 'Not yet migrated' });
});

export default router;
