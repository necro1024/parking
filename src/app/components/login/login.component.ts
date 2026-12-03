import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main class="login-screen">
      <section class="login-panel" aria-labelledby="login-title">
        <div class="login-brand">
          <span class="login-brand-mark">P</span>
          <div><strong>Parking UTP</strong><small>Sistema de gestión de estacionamiento</small></div>
        </div>

        <div class="login-content">
          <p class="login-eyebrow">ACCESO AL SISTEMA</p>
          <h1 id="login-title">Iniciar sesión</h1>
          <p class="login-description">Bienvenido. Ingresa tus credenciales para continuar.</p>

          @if (mensaje()) { <p class="login-error" role="alert">{{ mensaje() }}</p> }

          <form (ngSubmit)="entrar()" class="login-form">
            <label for="login-username">Usuario</label>
            <input id="login-username" name="username" [(ngModel)]="username" autocomplete="username" required maxlength="40" placeholder="Ingresa tu usuario">
            <label for="login-password">Contraseña</label>
            <input id="login-password" name="password" [(ngModel)]="password" type="password" autocomplete="current-password" required placeholder="Ingresa tu contraseña">
            <button class="login-submit" type="submit" [disabled]="auth.loading() || !username.trim() || !password">
              {{ auth.loading() ? 'Validando...' : 'Ingresar' }}
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </div>
        <p class="login-panel-footer">Acceso exclusivo para personal autorizado</p>
      </section>

      <section class="login-visual" aria-label="Campus de la Universidad Tecnológica del Perú">
        <img class="login-campus-image" src="images/utp-campus.jpeg" alt="Campus de la Universidad Tecnológica del Perú">
        <div class="login-visual-shade"></div>
        <div class="login-welcome">
          <p class="login-welcome-kicker">UNIVERSIDAD TECNOLÓGICA DEL PERÚ</p>
          <h2>Bienvenido al sistema</h2>
          <p>Gestiona las operaciones del estacionamiento de manera sencilla y segura.</p>
        </div>
        <p class="login-copyright">Parking UTP · Sistema de gestión de estacionamiento</p>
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
