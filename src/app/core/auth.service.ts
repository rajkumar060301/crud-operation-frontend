import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { API_BASE_URL } from './api.config';
import { LoginRequest, LoginResponse, RegisterRequest, RegisteredUser } from './api.models';

const TOKEN_KEY = 'crud_access_token';
const TOKEN_TYPE_KEY = 'crud_token_type';
const EXPIRES_AT_KEY = 'crud_token_expires_at';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokenSignal = signal<string | null>(this.readStoredToken());
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal()));

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router,
  ) {}

  register(payload: RegisterRequest): Observable<RegisteredUser> {
    return this.http.post<RegisteredUser>(`${API_BASE_URL}/api/v1/auth/register`, payload);
  }

  login(payload: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${API_BASE_URL}/api/v1/auth/login`, payload).pipe(
      tap((response) => this.storeSession(response)),
    );
  }

  logout(): void {
    this.clearStorage();
    this.tokenSignal.set(null);
    void this.router.navigateByUrl('/login');
  }

  token(): string | null {
    return this.tokenSignal();
  }

  private storeSession(response: LoginResponse): void {
    const expiresAt = Date.now() + response.expiresIn;
    this.writeStorage(TOKEN_KEY, response.accessToken);
    this.writeStorage(TOKEN_TYPE_KEY, response.tokenType || 'Bearer');
    this.writeStorage(EXPIRES_AT_KEY, String(expiresAt));
    this.tokenSignal.set(response.accessToken);
  }

  private readStoredToken(): string | null {
    if (!this.hasStorage()) {
      return null;
    }

    const token = localStorage.getItem(TOKEN_KEY);
    const expiresAt = Number(localStorage.getItem(EXPIRES_AT_KEY) || 0);

    if (!token || !expiresAt || Date.now() >= expiresAt) {
      this.clearStorage();
      return null;
    }

    return token;
  }

  private writeStorage(key: string, value: string): void {
    if (this.hasStorage()) {
      localStorage.setItem(key, value);
    }
  }

  private clearStorage(): void {
    if (!this.hasStorage()) {
      return;
    }

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_TYPE_KEY);
    localStorage.removeItem(EXPIRES_AT_KEY);
  }

  private hasStorage(): boolean {
    return typeof localStorage !== 'undefined';
  }
}
