import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main class="login-screen">
      <section class="login-card">
        <div class="login-brand"><span class="brand-mark">P</span><div><strong>Parking UTP</strong><small>Gestión de estacionamiento</small></div></div>
        <h1>Iniciar sesión</h1>
        <p class="muted">Ingresa con las credenciales asignadas por el administrador.</p>
        @if (mensaje()) { <p class="notice warning" role="alert">{{ mensaje() }}</p> }
        <form (ngSubmit)="entrar()" class="login-form">
          <label>Usuario<input name="username" [(ngModel)]="username" autocomplete="username" required maxlength="40"></label>
          <label>Contraseña<input name="password" [(ngModel)]="password" type="password" autocomplete="current-password" required></label>
          <button class="primary" [disabled]="auth.loading() || !username.trim() || !password">
            {{ auth.loading() ? 'Validando...' : 'Ingresar' }}
          </button>
        </form>
      </section>
    </main>
  `,
})
export class LoginComponent {
  readonly authenticated = output<void>();
  readonly auth = inject(AuthService);
  readonly mensaje = signal('');
  username = '';
  password = '';
  async entrar() {
    const result = await this.auth.login(this.username.trim(), this.password);
    this.mensaje.set(result.message);
    if (result.ok) this.authenticated.emit();
  }
}
