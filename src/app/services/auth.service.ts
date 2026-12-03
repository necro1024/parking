import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export type UserRole = 'admin' | 'employee';
export interface AuthUser { id: string; username: string; displayName: string; role: UserRole; }
interface LoginResponse { token: string; user: AuthUser; }
const API = 'https://parking-production-93062dc0.up.railway.app/api/auth';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<AuthUser | null>(this.restoreUser());
  readonly loading = signal(false);
  constructor(private readonly http: HttpClient) {
    if (sessionStorage.getItem('parking-token') && this.user()) {
      void firstValueFrom(this.http.get<AuthUser>(`${API}/me`)).then(user => {
        this.user.set(user); sessionStorage.setItem('parking-user', JSON.stringify(user));
      }).catch(() => this.logout());
    }
  }
  async login(username: string, password: string): Promise<{ ok: boolean; message: string }> {
    this.loading.set(true);
    try {
      const result = await firstValueFrom(this.http.post<LoginResponse>(`${API}/login`, { username, password }));
      sessionStorage.setItem('parking-token', result.token);
      sessionStorage.setItem('parking-user', JSON.stringify(result.user));
      this.user.set(result.user);
      return { ok: true, message: 'Sesión iniciada correctamente.' };
    } catch (error) {
      const e = error as { error?: { error?: string } };
      return { ok: false, message: e.error?.error ?? 'No se pudo iniciar sesión.' };
    } finally { this.loading.set(false); }
  }
  logout() {
    sessionStorage.removeItem('parking-token');
    sessionStorage.removeItem('parking-user');
    this.user.set(null);
  }
  private restoreUser(): AuthUser | null {
    try { return JSON.parse(sessionStorage.getItem('parking-user') ?? 'null') as AuthUser | null; }
    catch { return null; }
  }
}
