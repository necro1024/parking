import { Pool } from 'pg';

if (!process.env.DATABASE_URL) {
  throw new Error('Falta configurar DATABASE_URL. Añade la variable de PostgreSQL en Railway o en .env.');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on('error', (error) => {
  console.error('Error inesperado en el pool PostgreSQL:', error);
});
