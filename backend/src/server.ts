import 'dotenv/config';
import { app } from './app';
import { pool } from './config/database';

const port = Number(process.env.PORT) || 3000;

async function start() {
  try {
    await pool.query('SELECT 1');
    app.listen(port, '0.0.0.0', () => console.log(`Parking UTP API escuchando en el puerto ${port}`));
  } catch (error) {
    console.error('No se pudo conectar con PostgreSQL:', error);
    process.exit(1);
  }
}

start();
