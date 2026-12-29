import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

interface AdminLoginResponse {
  authenticated: boolean;
  isAdmin: boolean;
  displayName: string;
}

@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly http = inject(HttpClient);
  private readonly storageKey = 'commander-league-admin-auth';
  private readonly usernameStorageKey = 'commander-league-admin-username';
  private readonly displayNameStorageKey = 'commander-league-admin-display-name';

  private readonly _username = signal(this.readStoredUsername());
  private readonly _displayName = signal(this.readStoredDisplayName());
  private readonly _isAdmin = signal(
    this.readStoredAuthState() && this._username() !== null && this._displayName() !== null,
  );
  readonly isAdmin = computed(() => this._isAdmin());
  readonly username = this._username.asReadonly();
  readonly displayName = computed(() => this._displayName() ?? '');

  login(email: string, password: string): Observable<boolean> {
    return this.http
      .post<AdminLoginResponse>('/api/admin/login', {
        username: email,
        password,
      })
      .pipe(
        tap((response) => {
          const isAdmin = Boolean(response.authenticated && response.isAdmin);
          if (isAdmin && typeof response.displayName !== 'string') {
            this.logout();
            throw new Error('Admin login response is missing account details.');
          }
          this._username.set(isAdmin ? email.trim() : null);
          this._displayName.set(isAdmin ? response.displayName : null);
          this._isAdmin.set(isAdmin);
          this.persistAuthState(isAdmin);
        }),
        map((response) => Boolean(response.authenticated && response.isAdmin)),
      );
  }

  logout(): void {
    this._isAdmin.set(false);
    this._username.set(null);
    this._displayName.set(null);
    this.persistAuthState(false);
  }

  updateDisplayName(displayName: string): void {
    this._displayName.set(displayName);
    this.persistAuthState(this._isAdmin());
  }

  private readStoredDisplayName(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    return localStorage.getItem(this.displayNameStorageKey);
  }

  private readStoredUsername(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }

    return localStorage.getItem(this.usernameStorageKey)?.trim() || null;
  }

  private readStoredAuthState(): boolean {
    if (typeof localStorage === 'undefined') {
      return false;
    }

    return localStorage.getItem(this.storageKey) === 'true';
  }

  private persistAuthState(isAdmin: boolean): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    localStorage.setItem(this.storageKey, String(isAdmin));
    const username = this._username();
    const displayName = this._displayName();
    if (isAdmin && username && displayName !== null) {
      localStorage.setItem(this.usernameStorageKey, username);
      localStorage.setItem(this.displayNameStorageKey, displayName);
    } else {
      localStorage.removeItem(this.usernameStorageKey);
      localStorage.removeItem(this.displayNameStorageKey);
    }
  }
}
