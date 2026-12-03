import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

interface Employee { id:string; username:string; display_name:string; role:'employee'; active:boolean; created_at:string; }
interface Attendance { id:string; username:string; display_name:string; clock_in:string; clock_out:string|null; duration_seconds:number|null; }
const API='https://parking-production-93062dc0.up.railway.app/api/auth';

@Component({
  selector:'app-personnel',
  imports:[FormsModule,DatePipe],
  templateUrl:'./personnel.component.html',
})
export class PersonnelComponent {
  private readonly http=inject(HttpClient);
  readonly tab=signal<'employees'|'attendance'>('employees');
  readonly employees=signal<Employee[]>([]);
  readonly attendance=signal<Attendance[]>([]);
  readonly loading=signal(false);
  readonly saving=signal(false);
  readonly notice=signal<{ok:boolean;message:string}|null>(null);
  displayName='';
  username='';
  password='';

  constructor(){ void this.loadEmployees(); void this.loadAttendance(); }

  async loadEmployees(){
    this.loading.set(true);
    try { this.employees.set(await firstValueFrom(this.http.get<Employee[]>(`${API}/employees`))); }
    catch { this.notice.set({ok:false,message:'No se pudo cargar la lista de empleados.'}); }
    finally { this.loading.set(false); }
  }
  async loadAttendance(){
    try { this.attendance.set(await firstValueFrom(this.http.get<Attendance[]>(`${API}/attendance`))); }
    catch { this.notice.set({ok:false,message:'No se pudo cargar el historial de asistencia.'}); }
  }
  async createEmployee(){
    if(this.saving()) return;
    this.saving.set(true); this.notice.set(null);
    try {
      await firstValueFrom(this.http.post(`${API}/employees`,{displayName:this.displayName.trim(),username:this.username.trim(),password:this.password}));
      this.notice.set({ok:true,message:'Empleado creado correctamente. Entrega sus credenciales de forma privada.'});
      this.displayName=''; this.username=''; this.password='';
      await this.loadEmployees();
    } catch(error) {
      const e=error as {error?:{error?:string}};
      this.notice.set({ok:false,message:e.error?.error??'No se pudo crear el empleado.'});
    } finally { this.saving.set(false); }
  }
  async toggleEmployee(employee:Employee){
    try {
      await firstValueFrom(this.http.patch(`${API}/employees/${employee.id}/status`,{active:!employee.active}));
      this.notice.set({ok:true,message:employee.active?'Cuenta desactivada.':'Cuenta activada.'});
      await this.loadEmployees();
    } catch { this.notice.set({ok:false,message:'No se pudo actualizar el estado de la cuenta.'}); }
  }
  formatDuration(seconds:number|null):string {
    if(seconds===null) return 'En jornada';
    const h=Math.floor(seconds/3600),m=Math.floor((seconds%3600)/60);
    return `${h} h ${m} min`;
  }
}
