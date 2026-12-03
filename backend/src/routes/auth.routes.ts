import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/database';
import { authenticate, requireAdmin } from '../auth/middleware';
import { createToken, hashPassword, verifyPassword } from '../auth/security';

export const authRouter = Router();
const loginSchema = z.object({ username: z.string().trim().min(3).max(40), password: z.string().min(1).max(200) });
const employeeSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  displayName: z.string().trim().min(2).max(100),
  password: z.string().min(12).max(200)
});

authRouter.post('/login', async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Ingresa usuario y contraseña válidos.' });
  try {
    const { rows } = await pool.query(
      'SELECT id, username, display_name, password_hash, role, active FROM app_users WHERE lower(username)=lower($1) LIMIT 1',
      [parsed.data.username]
    );
    const user = rows[0];
    if (!user || !user.active || !verifyPassword(parsed.data.password, user.password_hash))
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    const identity = { id: user.id, username: user.username, displayName: user.display_name, role: user.role };
    res.json({ token: createToken(identity), user: identity });
  } catch (error) { next(error); }
});

authRouter.get('/me', authenticate, (req, res) => res.json(res.locals.user));

authRouter.post('/employees', authenticate, requireAdmin, async (req, res, next) => {
  const parsed = employeeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Datos inválidos. La contraseña debe tener al menos 12 caracteres.' });
  try {
    const { rows } = await pool.query(
      "INSERT INTO app_users(username,display_name,password_hash,role) VALUES($1,$2,$3,'employee') RETURNING id,username,display_name,role,active,created_at",
      [parsed.data.username, parsed.data.displayName, hashPassword(parsed.data.password)]
    );
    res.status(201).json(rows[0]);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return res.status(409).json({ error: 'Ese nombre de usuario ya existe.' });
    next(error);
  }
});

authRouter.get('/employees', authenticate, requireAdmin, async (_req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT id,username,display_name,role,active,created_at FROM app_users WHERE role='employee' ORDER BY display_name");
    res.json(rows);
  } catch (error) { next(error); }
});

authRouter.patch('/employees/:id/status', authenticate, requireAdmin, async (req, res, next) => {
  const parsed = z.object({ active: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Estado inválido.' });
  try {
    const { rows } = await pool.query("UPDATE app_users SET active=$2 WHERE id=$1 AND role='employee' RETURNING id,username,display_name,role,active", [req.params.id, parsed.data.active]);
    if (!rows.length) return res.status(404).json({ error: 'Empleado no encontrado.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

authRouter.post('/attendance/start', authenticate, async (_req, res, next) => {
  try {
    const user = res.locals.user as { id: string };
    const open = await pool.query("SELECT id FROM employee_attendance WHERE user_id=$1 AND clock_out IS NULL LIMIT 1", [user.id]);
    if (open.rowCount) return res.status(409).json({ error: 'Ya tienes una jornada abierta.' });
    const { rows } = await pool.query('INSERT INTO employee_attendance(user_id) VALUES($1) RETURNING id,clock_in,clock_out', [user.id]);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

authRoutes.post('/attendance/end', authenticate, async (_req, res, next) => {
  try {
    const user = res.locals.user as { id: string };
    const { rows } = await pool.query(
      'UPDATE employee_attendance SET clock_out=NOW() WHERE id=(SELECT id FROM employee_attendance WHERE user_id=$1 AND clock_out IS NULL ORDER BY clock_in DESC LIMIT 1) RETURNING id,clock_in,clock_out',
      [user.id]
    );
    if (!rows.length) return res.status(409).json({ error: 'No tienes una jornada abierta.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

authRoutes.get('/attendance/mine', authenticate, async (_req, res, next) => {
  try {
    const user = res.locals.user as { id: string };
    const { rows } = await pool.query('SELECT id,clock_in,clock_out FROM employee_attendance WHERE user_id=$1 ORDER BY clock_in DESC LIMIT 100', [user.id]);
    res.json(rows);
  } catch (error) { next(error); }
});

authRoutes.get('/attendance', authenticate, requireAdmin, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT a.id,u.username,u.display_name,a.clock_in,a.clock_out,
        CASE WHEN a.clock_out IS NULL THEN NULL ELSE EXTRACT(EPOCH FROM (a.clock_out-a.clock_in))::bigint END AS duration_seconds
      FROM employee_attendance a JOIN app_users u ON u.id=a.user_id
      ORDER BY a.clock_in DESC LIMIT 500
    `);
    res.json(rows);
  } catch (error) { next(error); }
});
