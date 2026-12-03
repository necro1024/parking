import express, { ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { parkingRouter } from './routes/parking.routes';
import { authRouter } from './routes/auth.routes';
import { authenticate } from './auth/middleware';

export const app = express();
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:4200')
  .split(',').map(origin => origin.trim()).filter(Boolean);

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origen no permitido por CORS.'));
  }
}));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'parking-utp-api' }));
app.use('/api/auth', authRouter);
app.use('/api/parking', authenticate, parkingRouter);

app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Error interno del servidor.' });
};
app.use(errorHandler);
