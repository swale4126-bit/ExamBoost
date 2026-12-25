import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.routes.js';
import coursesRoutes from './routes/courses.routes.js';
import examsRoutes from './routes/exams.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import adminRoutes from './routes/admin.routes.js';
import revisionRoutes from './routes/revision.routes.js';
import gamesRoutes from './routes/games.routes.js';
import searchRoutes from './routes/search.routes.js';
import feedbackRoutes from './routes/feedback.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((s) => s.trim().replace(/\/$/, ''))
  : ['http://localhost:5173', 'http://localhost:5174'];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/$/, '');
      if (
        allowedOrigins.includes(clean) ||
        /^https:\/\/examboost([a-z0-9-]+)?\.vercel\.app$/i.test(clean) ||
        /^http:\/\/localhost:\d+$/.test(clean)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ThinkPrep / ExaBoost API', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/courses', coursesRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/revision', revisionRoutes);
app.use('/api/games', gamesRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/feedback', feedbackRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use(errorHandler);

export default app;
