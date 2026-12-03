import { Component, input, output, signal } from '@angular/core';
import { UserRole } from '../../services/auth.service';

export const SECCIONES = [
  { id:'inicio',nombre:'Inicio',icono:'bi-grid-1x2',adminOnly:false },
  { id:'ingreso',nombre:'Registrar ingreso',icono:'bi-box-arrow-in-right',adminOnly:false, employeeOnly:true },
  { id:'salida',nombre:'Registrar salida',icono:'bi-box-arrow-right',adminOnly:false, employeeOnly:true },
  { id:'estacionados',nombre:'Vehículos estacionados',icono:'bi-car-front',adminOnly:false },
  { id:'historial',nombre:'Historial',icono:'bi-clock-history',adminOnly:true },
  { id:'estadisticas',nombre:'Estadísticas',icono:'bi-bar-chart',adminOnly:true },
  { id:'reportes',nombre:'Reportes',icono:'bi-file-earmark-text',adminOnly:true },
  { id:'administracion',nombre:'Administración',icono:'bi-gear',adminOnly:true },
  { id:'personal',nombre:'Empleados y asistencia',icono:'bi-people',adminOnly:true },
] as const;
export type Seccion = typeof SECCIONES[number]['id'];

@Component({
  selector:'app-navbar',
  template:`
    <aside class="sidebar">
      <div class="brand">
        <a href="#inicio" (click)="abierto.set(false)"><span class="brand-mark">P</span><span>Parking <strong>UTP</strong><small>{{ rol()==='admin'?'Administrador':'Empleado' }}</small></span></a>
        <button type="button" class="menu-toggle" aria-controls="parking-nav" [attr.aria-expanded]="abierto()" (click)="abierto.update(v=>!v)">Menú</button>
      </div>
      <nav id="parking-nav" [class.open]="abierto()" aria-label="Navegación principal">
        @for (seccion of secciones; track seccion.id) {
          @if ((!seccion.adminOnly || rol()==='admin') && (!('employeeOnly' in seccion) || rol()==='employee')) {
            @if (seccion.id==='historial') { <div class="nav-divider"></div> }
            <a [href]="'#'+seccion.id" [attr.aria-current]="actual()===seccion.id?'page':null" (click)="abierto.set(false)">
              <i [class]="'bi '+seccion.icono" aria-hidden="true"></i>{{ seccion.nombre }}
            </a>
          }
        }
      </nav>
      <div class="sidebar-note"><span></span>{{ displayName() }}<button type="button" class="logout-button" (click)="logout.emit()">Cerrar sesión</button></div>
    </aside>
  `,
})
export class NavbarComponent {
  readonly actual=input.required<Seccion>();
  readonly rol=input.required<UserRole>();
  readonly displayName=input('Sesión activa');
  readonly logout=output<void>();
  readonly abierto=signal(false);
  readonly secciones=SECCIONES;
}
