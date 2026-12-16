import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { apiRouter } from './routes.js';
import { errorHandler } from './errors.js';

const app = express();
const allowedOrigins = (process.env.API_ORIGINS || '')
  .split(',')
  .map((item) => item.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.disable('x-powered-by');
const trustProxy = process.env.TRUST_PROXY;
if (trustProxy) {
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy);
}
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin(origin, callback) {
    const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
    if (!origin || allowedOrigins.includes(normalizedOrigin) || (process.env.NODE_ENV !== 'production' && allowedOrigins.length === 0)) {
      return callback(null, true);
    }
    return callback(new Error('Origin tidak diizinkan.'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api', apiRouter);
app.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError) return errorHandler(error, _req, res, next);
  if (error.message === 'Origin tidak diizinkan.') {
    return res.status(403).json({ error: { code: 'CORS_REJECTED', message: error.message } });
  }
  return next(error);
});
app.use(errorHandler);

export default app;
