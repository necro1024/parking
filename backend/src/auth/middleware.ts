import { NextFunction, Request, Response } from 'express';
import { verifyToken } from './security';

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const value = req.header('authorization') ?? '';
  const token = value.startsWith('Bearer ') ? value.slice(7) : '';
  const user = token ? verifyToken(token) : null;
  if (!user) return res.status(401).json({ error: 'Sesión inválida o expirada. Inicia sesión nuevamente.' });
  res.locals.user = user;
  next();
}
export function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  if (res.locals.user?.role !== 'admin') return res.status(403).json({ error: 'No tienes permisos para realizar esta operación.' });
  next();
}
