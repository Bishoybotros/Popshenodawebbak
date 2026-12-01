import express from 'express';
import session from 'express-session';
import ejs from 'ejs';
import path from 'path';
import { fileURLToPath } from 'url';
import router from './routes/index.js';
import { uploadedFiles } from './data/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'pope-shenouda-seminary-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    }
  })
);

// Expose session user & flash (TempData equivalent) to all views
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.currentPath = req.path;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;

  res.renderPage = async (view, data = {}) => {
    try {
      const viewFile = path.join(__dirname, 'views', `${view}.ejs`);
      const layoutFile = path.join(__dirname, 'views', 'shared', 'layout.ejs');
      const locals = { ...res.locals, ...data };
      const body = await ejs.renderFile(viewFile, locals);
      const html = await ejs.renderFile(layoutFile, {
        title: locals.title || 'الصفحة الرئيسية',
        description: locals.description || 'Pope Shenouda Seminary - الكلية الإكليريكية',
        styles: locals.styles || '',
        scripts: locals.scripts || '',
        currentUser: locals.currentUser,
        currentPath: locals.currentPath,
        flash: locals.flash,
        body
      });
      res.send(html);
    } catch (err) {
      next(err);
    }
  };

  next();
});

// Serve in-memory uploaded books if requested
app.get('/books/:filename', (req, res, next) => {
  const fileData = uploadedFiles.get(req.params.filename);
  if (fileData) {
    res.setHeader('Content-Type', fileData.mimetype || 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileData.originalname)}"`);
    return res.send(fileData.buffer);
  }
  next();
});

// Serve static files from wwwroot
app.use(express.static(path.join(__dirname, 'wwwroot')));

// Application routes
app.use('/', router);

// 404 fallback
app.use((req, res) => {
  res.status(404).send('Page not found');
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Internal server error');
});

app.listen(PORT, HOST, () => {
  console.log(`Pope Shenouda Seminary server running at http://${HOST}:${PORT}`);
});
