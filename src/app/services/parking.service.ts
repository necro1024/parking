import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  Estacionamiento, Incidencia, RegistroEstacionamiento, Rol, TARIFAS, TipoIncidencia,
  TipoVehiculo, Usuario, ZonaId, crearVehiculo, normalizarPlaca, ocupacionPorZona, porcentaje,
} from '../models/parking.model';

interface Configuracion {
  tarifas: Record<TipoVehiculo, number>;
  umbral: number;
}
interface EstadoParking {
  registros: readonly RegistroEstacionamiento[];
  incidencias: readonly Incidencia[];
  configuracion: Configuracion;
}
interface Resultado { ok: boolean; mensaje: string; }

interface ApiRecord {
  id: string; plate: string; role: Rol; vehicle_type: TipoVehiculo; zone_id: ZonaId;
  entry_at: string; exit_at: string | null; hourly_rate: string | number;
  duration_ms: string | number | null; total_fee: string | number | null;
  status: 'EN_CURSO' | 'FINALIZADO';
  changes?: Array<{ from: ZonaId; to: ZonaId; date: string; reason: string; responsible: string }>;
}
interface ApiIncident {
  id: string; created_at: string; type: TipoIncidencia; description: string;
  responsible: string; status: 'ABIERTA' | 'RESUELTA';
}

const API = 'https://parking-production-93062dc0.up.railway.app/api/parking';

@Injectable({ providedIn: 'root' })
export class ParkingService {
  private readonly estado = signal<EstadoParking>({
    registros: [], incidencias: [], configuracion: { tarifas: TARIFAS, umbral: 75 },
  });
  private readonly error = signal('');
  private readonly cargando = signal(true);
  readonly errorAlmacenamiento = this.error.asReadonly();
  readonly cargandoDatos = this.cargando.asReadonly();
  readonly puedeGuardar = true;
  readonly registros = computed(() => this.estado().registros);
  readonly incidencias = computed(() => this.estado().incidencias);
  readonly configuracion = computed(() => this.estado().configuracion);
  readonly activos = computed(() => this.registros().filter(r => r.estado === 'EN_CURSO'));
  readonly zonas = computed(() => ocupacionPorZona(this.registros(), this.configuracion().umbral));
  readonly resumen = computed(() => {
    const capacidad = this.zonas().reduce((total, zona) => total + zona.capacidad, 0);
    const ocupados = this.activos().length;
    return { capacidad, ocupados, libres: capacidad - ocupados, ocupacion: porcentaje(ocupados, capacidad) };
  });

  constructor(private readonly http: HttpClient) { void this.cargar(); }

  zonasPermitidas(rol: Rol, tipo: TipoVehiculo) {
    return new Estacionamiento().zonasPermitidas(new Usuario(rol), tipo);
  }

  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const [records, incidents, config] = await Promise.all([
        firstValueFrom(this.http.get<ApiRecord[]>(`${API}/records`)),
        firstValueFrom(this.http.get<ApiIncident[]>(`${API}/incidents`)),
        firstValueFrom(this.http.get<{ auto: number; moto: number; threshold: number }>(`${API}/config`)),
      ]);
      this.estado.set({
        registros: records.map(r => this.mapRecord(r)),
        incidencias: incidents.map(i => this.mapIncident(i)),
        configuracion: { tarifas: { auto: Number(config.auto), moto: Number(config.moto) }, umbral: Number(config.threshold) },
      });
      this.error.set('');
    } catch (e) {
      this.error.set(this.mensajeError(e, 'No se pudieron cargar los datos desde Railway.'));
    } finally { this.cargando.set(false); }
  }

  async registrarIngreso(placa: string, rol: Rol, tipo: TipoVehiculo, zona: ZonaId): Promise<Resultado> {
    const normalizada = normalizarPlaca(placa);
    if (!/^[A-Z0-9]{3,10}$/.test(normalizada)) return this.fallo('Ingresa una placa válida.');
    if (!this.zonasPermitidas(rol, tipo).some(z => z.id === zona)) return this.fallo('Selecciona una zona autorizada.');
    try {
      await firstValueFrom(this.http.post<ApiRecord>(`${API}/entries`, {
        plate: normalizada, role: rol, vehicleType: tipo, zoneId: zona,
      }));
      await this.cargar();
      return { ok: true, mensaje: `Ingreso registrado para ${normalizada} en Zona ${zona}.` };
    } catch (e) { return this.fallo(this.mensajeError(e, 'No se pudo registrar el ingreso.')); }
  }

  async registrarSalida(id: string): Promise<Resultado> {
    try {
      const registro = this.registros().find(r => r.id === id);
      const result = await firstValueFrom(this.http.post<ApiRecord>(`${API}/records/${encodeURIComponent(id)}/exit`, {}));
      await this.cargar();
      return { ok: true, mensaje: `Salida de ${result.plate} registrada. Tarifa S/ ${Number(result.total_fee).toFixed(2)}.` };
    } catch (e) { return this.fallo(this.mensajeError(e, 'No se pudo registrar la salida.')); }
  }

  async guardarConfiguracion(auto: number, moto: number, umbral: number): Promise<Resultado> {
    if (![auto, moto].every(n => Number.isFinite(n) && n >= 0) || !Number.isInteger(umbral) || umbral < 1 || umbral > 99)
      return this.fallo('Ingresa tarifas válidas y un umbral entero entre 1 y 99 %.');
    try {
      await firstValueFrom(this.http.put(`${API}/config`, { auto, moto, threshold: umbral }));
      await this.cargar();
      return { ok: true, mensaje: 'Configuración guardada en Railway.' };
    } catch (e) { return this.fallo(this.mensajeError(e, 'No se pudo guardar la configuración.')); }
  }

  async registrarIncidencia(tipo: TipoIncidencia, descripcion: string, responsable: string): Promise<Resultado> {
    if (!descripcion.trim()) return this.fallo('Escribe una descripción para registrar la incidencia.');
    try {
      await firstValueFrom(this.http.post(`${API}/incidents`, { type: tipo, description: descripcion.trim(), responsible: responsable.trim() }));
      await this.cargar();
      return { ok: true, mensaje: 'Incidencia registrada.' };
    } catch (e) { return this.fallo(this.mensajeError(e, 'No se pudo registrar la incidencia.')); }
  }

  async resolverIncidencia(id: string): Promise<Resultado> {
    try {
      await firstValueFrom(this.http.patch(`${API}/incidents/${encodeURIComponent(id)}/resolve`, {}));
      await this.cargar();
      return { ok: true, mensaje: 'Incidencia resuelta.' };
    } catch (e) { return this.fallo(this.mensajeError(e, 'No se pudo resolver la incidencia.')); }
  }

  async corregirZona(id: string, zona: ZonaId, motivo: string, responsable: string): Promise<Resultado> {
    if (!motivo.trim() || !responsable.trim()) return this.fallo('Indica el motivo y el responsable.');
    try {
      await firstValueFrom(this.http.patch(`${API}/records/${encodeURIComponent(id)}/zone`, {
        zoneId: zona, reason: motivo.trim(), responsible: responsable.trim(),
      }));
      await this.cargar();
      return { ok: true, mensaje: `Zona corregida a ${zona}.` };
    } catch (e) { return this.fallo(this.mensajeError(e, 'No se pudo corregir la zona.')); }
  }

  private mapRecord(r: ApiRecord): RegistroEstacionamiento {
    const cambios = (r.changes ?? []).map(c => ({
      desde: c.from, hasta: c.to, fecha: new Date(c.date).getTime(),
      motivo: c.reason, responsable: c.responsible,
    }));
    return {
      id: r.id, placa: r.plate, rol: r.role, tipo: r.vehicle_type, zona: r.zone_id,
      ingreso: new Date(r.entry_at).getTime(),
      tarifaHora: Number(r.hourly_rate),
      estado: r.status,
      salida: r.exit_at ? new Date(r.exit_at).getTime() : null,
      duracionMs: r.duration_ms === null ? null : Number(r.duration_ms),
      tarifa: r.total_fee === null ? null : Number(r.total_fee),
      cambios,
    } as RegistroEstacionamiento;
  }

  private mapIncident(i: ApiIncident): Incidencia {
    return { id: i.id, fecha: new Date(i.created_at).getTime(), tipo: i.type,
      descripcion: i.description, responsable: i.responsible, estado: i.status };
  }

  private fallo(mensaje: string): Resultado { return { ok: false, mensaje }; }

  private mensajeError(error: unknown, fallback: string): string {
    const e = error as { error?: { error?: string }; message?: string };
    return e?.error?.error || e?.message || fallback;
  }
}
