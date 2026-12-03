import 'dotenv/config';
import { app } from './app';
import { pool } from './config/database';
import { hashPassword } from './auth/security';

const port = Number(process.env.PORT) || 3000;

async function ensureInitialAdmin() {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!username && !password) return;
  if (!username || !password || password.length < 12) {
    throw new Error('Configura ADMIN_USERNAME y ADMIN_PASSWORD (mínimo 12 caracteres) juntos en Railway.');
  }
  const existing = await pool.query("SELECT id FROM app_users WHERE role='admin' LIMIT 1");
  if (existing.rowCount) return;
  await pool.query(
    "INSERT INTO app_users(username,display_name,password_hash,role) VALUES($1,$1,$2,'admin')",
    [username, hashPassword(password)]
  );
  console.log('Cuenta inicial de administrador creada.');
}

async function start() {
  try {
    await pool.query('SELECT 1');
    await ensureInitialAdmin();
    app.listen(port, '0.0.0.0', () => console.log(`Parking UTP API escuchando en el puerto ${port}`));
  } catch (error) {
    console.error('No se pudo iniciar la API:', error);
    process.exit(1);
  }
}

start();
