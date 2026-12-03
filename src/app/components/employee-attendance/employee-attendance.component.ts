import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

interface AttendanceRecord {
  id: string;
  clock_in: string;
  clock_out: string | null;
}

const API = 'https://parking-production-93062dc0.up.railway.app/api/auth';

@Component({
  selector: 'app-employee-attendance',
  imports: [DatePipe],
  templateUrl: './employee-attendance.component.html',
})
export class EmployeeAttendanceComponent {
  private readonly http = inject(HttpClient);
  readonly records = signal<AttendanceRecord[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly notice = signal<{ ok: boolean; message: string } | null>(null);
  readonly jornadaAbierta = signal<AttendanceRecord | null>(null);

  constructor() { void this.load(); }

  async load() {
    this.loading.set(true);
    try {
      const records = await firstValueFrom(this.http.get<AttendanceRecord[]>(API + '/attendance/mine'));
      this.records.set(records);
      this.jornadaAbierta.set(records.find(record => !record.clock_out) ?? null);
      this.notice.set(null);
    } catch {
      this.notice.set({ ok: false, message: 'No se pudieron cargar tus asistencias. Comprueba tu conexión e inicia sesión nuevamente si es necesario.' });
    } finally {
      this.loading.set(false);
    }
  }

  async startShift() {
    if (this.busy() || this.jornadaAbierta()) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.post(API + '/attendance/start', {}));
      this.notice.set({ ok: true, message: 'Entrada laboral registrada correctamente.' });
      await this.load();
    } catch (error) {
      const e = error as { error?: { error?: string } };
      this.notice.set({ ok: false, message: e.error?.error ?? 'No se pudo registrar la entrada laboral.' });
    } finally {
      this.busy.set(false);
    }
  }

  async endShift() {
    if (this.busy() || !this.jornadaAbierta()) return;
    this.busy.set(true);
    this.notice.set(null);
    try {
      await firstValueFrom(this.http.post(API + '/attendance/end', {}));
      this.notice.set({ ok: true, message: 'Salida laboral registrada correctamente.' });
      await this.load();
    } catch (error) {
      const e = error as { error?: { error?: string } };
      this.notice.set({ ok: false, message: e.error?.error ?? 'No se pudo registrar la salida laboral.' });
    } finally {
      this.busy.set(false);
    }
  }
}
