import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../config/database';
import { isAllowed, isValidPlate, normalizePlate, UserRole, VehicleType, ZoneId } from '../utils/rules';

export const parkingRouter = Router();

const entrySchema = z.object({
  plate: z.string().min(1).max(16),
  role: z.enum(['estudiante','docente','visita']),
  vehicleType: z.enum(['auto','moto']),
  zoneId: z.enum(['A','B','C'])
});
const incidentSchema = z.object({
  type: z.enum(['Error de registro','Ingreso duplicado','Diferencia de conteo','Corrección de zona','Sin cupo','Otro']),
  description: z.string().trim().min(1).max(2000),
  responsible: z.string().trim().max(120).default('')
});

parkingRouter.get('/summary', async (_req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT COALESCE(SUM(z.capacity),0)::int AS capacity,
             COUNT(r.id) FILTER (WHERE r.status='EN_CURSO')::int AS occupied,
             (COALESCE(SUM(z.capacity),0) - COUNT(r.id) FILTER (WHERE r.status='EN_CURSO'))::int AS available,
             CASE WHEN COALESCE(SUM(z.capacity),0)=0 THEN 0
                  ELSE ROUND(COUNT(r.id) FILTER (WHERE r.status='EN_CURSO') * 100.0 / SUM(z.capacity), 1) END AS occupancy
      FROM parking_zones z LEFT JOIN parking_records r ON r.zone_id=z.id
      GROUP BY z.id
    `);
    const totals = result.rows.reduce((a, r) => ({
      capacity: a.capacity + Number(r.capacity),
      occupied: a.occupied + Number(r.occupied),
      available: a.available + Number(r.available)
    }), { capacity: 0, occupied: 0, available: 0 });
    res.json({ ...totals, occupancy: totals.capacity ? Number((totals.occupied * 100 / totals.capacity).toFixed(1)) : 0 });
  } catch (error) { next(error); }
});

parkingRouter.get('/zones', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT z.id, z.name, z.capacity,
        COUNT(r.id) FILTER (WHERE r.status='EN_CURSO')::int AS occupied,
        (z.capacity - COUNT(r.id) FILTER (WHERE r.status='EN_CURSO'))::int AS available,
        CASE WHEN z.capacity=0 THEN 0 ELSE ROUND(COUNT(r.id) FILTER (WHERE r.status='EN_CURSO')*100.0/z.capacity,1) END AS occupancy
      FROM parking_zones z LEFT JOIN parking_records r ON r.zone_id=z.id
      GROUP BY z.id ORDER BY z.id
    `);
    const threshold = await pool.query('SELECT occupancy_alert_threshold FROM parking_config WHERE id=1');
    const limit = Number(threshold.rows[0]?.occupancy_alert_threshold ?? 75);
    res.json(rows.map(z => ({ ...z, state: Number(z.occupancy) >= 100 ? 'Lleno' : Number(z.occupancy) >= limit ? 'Casi lleno' : 'Disponible' })));
  } catch (error) { next(error); }
});

parkingRouter.get('/records', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const plate = typeof req.query.plate === 'string' ? normalizePlate(req.query.plate) : undefined;
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 1000);
    const values: unknown[] = [];
    const conditions: string[] = [];
    if (status && ['EN_CURSO','FINALIZADO'].includes(status)) { values.push(status); conditions.push(`r.status=$${values.length}`); }
    if (plate) { values.push(`%${plate}%`); conditions.push(`r.plate ILIKE $${values.length}`); }
    values.push(limit);
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(`
      SELECT r.*, COALESCE(json_agg(json_build_object(
        'from', c.from_zone, 'to', c.to_zone, 'date', c.changed_at,
        'reason', c.reason, 'responsible', c.responsible
      )) FILTER (WHERE c.id IS NOT NULL), '[]') AS changes
      FROM parking_records r LEFT JOIN parking_zone_changes c ON c.record_id=r.id
      ${where} GROUP BY r.id ORDER BY r.entry_at DESC LIMIT $${values.length}
    `, values);
    res.json(rows);
  } catch (error) { next(error); }
});

parkingRouter.post('/entries', async (req, res, next) => {
  const parsed = entrySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Datos de ingreso inválidos.', details: parsed.error.flatten() });
  const data = parsed.data;
  const plate = normalizePlate(data.plate);
  if (!isValidPlate(plate)) return res.status(400).json({ error: 'Ingresa una placa válida.' });
  if (!isAllowed(data.role as UserRole, data.vehicleType as VehicleType, data.zoneId as ZoneId)) {
    return res.status(400).json({ error: 'El perfil y tipo de vehículo no están autorizados para esa zona.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('parking-capacity'))");
    const duplicate = await client.query("SELECT id FROM parking_records WHERE plate=$1 AND status='EN_CURSO'", [plate]);
    if (duplicate.rowCount) { await client.query('ROLLBACK'); return res.status(409).json({ error: `La placa ${plate} ya tiene un ingreso activo.` }); }
    const zone = await client.query(`
      SELECT z.capacity, COUNT(r.id) FILTER (WHERE r.status='EN_CURSO')::int AS occupied
      FROM parking_zones z LEFT JOIN parking_records r ON r.zone_id=z.id
      WHERE z.id=$1 GROUP BY z.id
    `, [data.zoneId]);
    if (!zone.rowCount || Number(zone.rows[0].occupied) >= Number(zone.rows[0].capacity)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: `La Zona ${data.zoneId} está llena.` });
    }
    const config = await client.query('SELECT auto_hourly_rate,moto_hourly_rate FROM parking_config WHERE id=1');
    const rate = Number(data.vehicleType === 'auto' ? config.rows[0].auto_hourly_rate : config.rows[0].moto_hourly_rate);
    const { rows } = await client.query(`
      INSERT INTO parking_records (plate,role,vehicle_type,zone_id,hourly_rate)
      VALUES ($1,$2,$3,$4,$5) RETURNING *
    `, [plate, data.role, data.vehicleType, data.zoneId, rate]);
    await client.query('COMMIT');
    return res.status(201).json(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally { client.release(); }
});

parkingRouter.post('/records/:id/exit', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('parking-capacity'))");
    const found = await client.query("SELECT * FROM parking_records WHERE id=$1 AND status='EN_CURSO' FOR UPDATE", [req.params.id]);
    if (!found.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'El ingreso no existe o ya fue finalizado.' }); }
    const record = found.rows[0];
    const exit = new Date();
    const duration = Math.max(0, exit.getTime() - new Date(record.entry_at).getTime());
    const fee = Math.round(duration / 3600000 * Number(record.hourly_rate) * 100) / 100;
    const { rows } = await client.query(`
      UPDATE parking_records SET status='FINALIZADO',exit_at=$2,duration_ms=$3,total_fee=$4
      WHERE id=$1 RETURNING *
    `, [req.params.id, exit, duration, fee]);
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (error) { await client.query('ROLLBACK'); next(error); }
  finally { client.release(); }
});

parkingRouter.patch('/records/:id/zone', async (req, res, next) => {
  const schema = z.object({ zoneId: z.enum(['A','B','C']), reason: z.string().trim().min(1), responsible: z.string().trim().min(1).max(120) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Datos de corrección inválidos.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('parking-capacity'))");
    const found = await client.query("SELECT * FROM parking_records WHERE id=$1 AND status='EN_CURSO' FOR UPDATE", [req.params.id]);
    if (!found.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'No se encontró un ingreso activo.' }); }
    const record = found.rows[0];
    if (!isAllowed(record.role, record.vehicle_type, parsed.data.zoneId)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'La nueva zona no está autorizada.' }); }
    if (record.zone_id === parsed.data.zoneId) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Selecciona una zona diferente.' }); }
    const count = await client.query("SELECT COUNT(*)::int AS occupied FROM parking_records WHERE zone_id=$1 AND status='EN_CURSO'", [parsed.data.zoneId]);
    const capacity = await client.query('SELECT capacity FROM parking_zones WHERE id=$1', [parsed.data.zoneId]);
    if (Number(count.rows[0].occupied) >= Number(capacity.rows[0].capacity)) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'La zona seleccionada está llena.' }); }
    await client.query('INSERT INTO parking_zone_changes(record_id,from_zone,to_zone,reason,responsible) VALUES($1,$2,$3,$4,$5)', [record.id,record.zone_id,parsed.data.zoneId,parsed.data.reason,parsed.data.responsible]);
    const { rows } = await client.query('UPDATE parking_records SET zone_id=$2 WHERE id=$1 RETURNING *', [record.id,parsed.data.zoneId]);
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (error) { await client.query('ROLLBACK'); next(error); }
  finally { client.release(); }
});

parkingRouter.get('/config', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT auto_hourly_rate AS auto, moto_hourly_rate AS moto, occupancy_alert_threshold AS threshold FROM parking_config WHERE id=1');
    res.json(rows[0]);
  } catch (error) { next(error); }
});

parkingRouter.put('/config', async (req, res, next) => {
  const schema = z.object({ auto: z.number().finite().min(0), moto: z.number().finite().min(0), threshold: z.number().int().min(1).max(99) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Tarifas o umbral inválidos.' });
  try {
    const { rows } = await pool.query(`
      UPDATE parking_config SET auto_hourly_rate=$1,moto_hourly_rate=$2,occupancy_alert_threshold=$3,updated_at=NOW()
      WHERE id=1 RETURNING auto_hourly_rate AS auto,moto_hourly_rate AS moto,occupancy_alert_threshold AS threshold
    `, [parsed.data.auto,parsed.data.moto,parsed.data.threshold]);
    res.json(rows[0]);
  } catch (error) { next(error); }
});

parkingRouter.get('/incidents', async (_req, res, next) => {
  try { const { rows } = await pool.query('SELECT * FROM parking_incidents ORDER BY created_at DESC'); res.json(rows); }
  catch (error) { next(error); }
});

parkingRouter.post('/incidents', async (req, res, next) => {
  const parsed = incidentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Datos de incidencia inválidos.' });
  try {
    const { rows } = await pool.query('INSERT INTO parking_incidents(type,description,responsible) VALUES($1,$2,$3) RETURNING *',
      [parsed.data.type,parsed.data.description,parsed.data.responsible]);
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
});

parkingRouter.patch('/incidents/:id/resolve', async (req, res, next) => {
  try {
    const { rows } = await pool.query("UPDATE parking_incidents SET status='RESUELTA',resolved_at=NOW() WHERE id=$1 RETURNING *", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Incidencia no encontrada.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});
