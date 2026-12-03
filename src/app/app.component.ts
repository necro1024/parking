import { Component, HostListener, computed, effect, inject, signal } from '@angular/core';
import { NavbarComponent, SECCIONES, Seccion } from './components/navbar/navbar.component';
import { AccessFormComponent } from './components/access-form/access-form.component';
import { ZoneListComponent } from './components/zone-list/zone-list.component';
import { MovementTableComponent } from './components/movement-table/movement-table.component';
import { AnalyticsComponent } from './components/analytics/analytics.component';
import { AdministrationComponent } from './components/administration/administration.component';
import { LoginComponent } from './components/login/login.component';
import { PersonnelComponent } from './components/personnel/personnel.component';
import { EmployeeAttendanceComponent } from './components/employee-attendance/employee-attendance.component';
import { ParkingService } from './services/parking.service';
import { AuthService } from './services/auth.service';

const TITULOS: Record<Seccion, string> = {
  inicio: 'Resumen del estacionamiento', ingreso: 'Registrar ingreso', salida: 'Registrar salida',
  estacionados: 'Vehículos estacionados', historial: 'Historial de movimientos',
  estadisticas: 'Estadísticas y Reportes — Parking UTP', reportes: 'Reportes de estacionamiento',
  administracion: 'Administración', personal: 'Empleados y asistencia',
};

@Component({
  selector: 'app-root',
  imports: [NavbarComponent, AccessFormComponent, ZoneListComponent, MovementTableComponent, AnalyticsComponent, AdministrationComponent, LoginComponent, PersonnelComponent, EmployeeAttendanceComponent],
  template: `
    @if (!auth.user()) {
      <app-login (authenticated)="alIniciarSesion()" />
    } @else {
      <app-navbar [actual]="seccion()" [rol]="auth.user()!.role" (logout)="cerrarSesion()" />
      <main class="workspace" id="contenido">
        <header class="page-header">
          <div><p class="breadcrumb-label">Parking UTP <span>/</span> {{ nombreSeccion() }}</p><h1>{{ titulo() }}</h1></div>
          
        </header>
        @if (parking.errorAlmacenamiento()) { <p class="notice warning" role="status">{{ parking.errorAlmacenamiento() }}</p> }
        <div class="alerts no-print" role="status">
          @if (!parking.resumen().libres) { <p class="notice danger">Estacionamiento lleno. No quedan cupos disponibles.</p> }
          @else { @for (zona of parking.zonas(); track zona.id) { @if (zona.estado === 'Lleno') { <p class="notice danger">Zona {{ zona.id }} llena. No quedan cupos.</p> } @else if (zona.estado === 'Casi lleno') { <p class="notice warning">Zona {{ zona.id }} casi llena. Cupos disponibles: {{ zona.libres }}.</p> } } }
        </div>
        @switch (seccion()) {
          @case ('inicio') {
            @if (auth.user()?.role === 'employee') { <app-employee-attendance /> }
            <app-zone-list />
            <section class="panel"><div class="section-head"><h2>Últimos ingresos activos</h2><a href="#estacionados">Ver vehículos estacionados</a></div>
              <app-movement-table [registros]="recientes()" vacio="Todavía no hay vehículos estacionados." /></section>
          }
          @case ('ingreso') { <app-access-form modo="ingreso" /> }
          @case ('salida') { <app-access-form modo="salida" /> }
          @case ('estacionados') {
            <section class="panel">
              <div class="section-head"><h2>Vehículos estacionados</h2><strong>{{ parking.activos().length }} activos</strong></div>
              <div class="zone-tabs" role="tablist" aria-label="Filtrar vehículos por zona">
                @for (zona of zonas; track zona.id) {
                  <button type="button" role="tab" [attr.aria-selected]="zonaActiva() === zona.id" [class.active]="zonaActiva() === zona.id" (click)="zonaActiva.set(zona.id)">
                    Zona {{ zona.id }} <small>{{ cantidadZona(zona.id) }} vehículos</small>
                  </button>
                }
              </div>
              @let seleccionados = vehiculosZona();
              <h3 class="zone-tab-title">Zona {{ zonaActiva() }} — {{ nombreZona() }}</h3>
              <app-movement-table [registros]="seleccionados" vacio="No hay vehículos estacionados en esta zona." />
            </section>
          }
          @case ('historial') { <app-analytics modo="historial" /> }
          @case ('estadisticas') { <app-analytics modo="estadisticas" /> }
          @case ('reportes') { <app-analytics modo="reportes" /> }
          @case ('administracion') { <app-administration /> }
          @case ('personal') { <app-personnel /> }
        }
      </main>
    }
  `,
})
export class AppComponent {
  readonly parking = inject(ParkingService);
  readonly auth = inject(AuthService);
  readonly seccion = signal(this.leerSeccion());
  readonly zonaActiva = signal<'A'|'B'|'C'>('A');
  readonly zonas = [{id:'A' as const,nombre:'Docentes'},{id:'B' as const,nombre:'Estudiantes y docentes'},{id:'C' as const,nombre:'Estudiantes y visitas'}];
  readonly titulo = computed(() => TITULOS[this.seccion()]);
  readonly nombreSeccion = computed(() => SECCIONES.find(s => s.id === this.seccion())?.nombre);
  readonly recientes = computed(() => this.parking.activos().slice(-5).reverse());
  readonly nombreZona = computed(() => this.zonas.find(z => z.id === this.zonaActiva())?.nombre ?? '');
  readonly vehiculosZona = computed(() => this.parking.activos().filter(r => r.zona === this.zonaActiva()));
  cantidadZona(id: 'A'|'B'|'C'): number { return this.parking.activos().filter(r => r.zona === id).length; }
  constructor() {
    effect(() => { if (this.auth.user()) void this.parking.cargar(); });
  }
  alIniciarSesion() { void this.parking.cargar(); }
  cerrarSesion() { this.auth.logout(); window.location.hash = ''; this.seccion.set('inicio'); }
  @HostListener('window:hashchange') cambiarSeccion() {
    const requested = this.leerSeccion();
    const role = this.auth.user()?.role;
    const allowed = SECCIONES.find(s => s.id === requested && (!s.adminOnly || role === 'admin') && (!('employeeOnly' in s) || role === 'employee'));
    this.seccion.set(allowed?.id ?? 'inicio');
    if (!allowed) window.location.hash = '#inicio';
    window.scrollTo({ top: 0 });
  }
  private leerSeccion(): Seccion { return SECCIONES.find(s => '#' + s.id === window.location.hash)?.id ?? 'inicio'; }
}
