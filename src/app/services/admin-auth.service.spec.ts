import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AdminAuthService } from './admin-auth.service';

describe('AdminAuthService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.inject(HttpTestingController).verify();
  });

  it('retains the signed-in username and clears it on logout', () => {
    const service = TestBed.inject(AdminAuthService);
    service.login('admin@example.test', 'test-password').subscribe();
    TestBed.inject(HttpTestingController).expectOne('/api/admin/login').flush({
      authenticated: true,
      isAdmin: true,
      displayName: 'Admin Name',
    });
    expect(service.username()).toBe('admin@example.test');
    expect(service.displayName()).toBe('Admin Name');
    expect(service.isAdmin()).toBe(true);

    service.updateDisplayName('Updated Name');
    expect(localStorage.getItem('commander-league-admin-display-name')).toBe('Updated Name');
    service.logout();
    expect(service.username()).toBeNull();
    expect(service.isAdmin()).toBe(false);
    expect(localStorage.getItem('commander-league-admin-username')).toBeNull();
    expect(localStorage.getItem('commander-league-admin-display-name')).toBeNull();
  });

  it('does not trust an old login flag without an account username', () => {
    localStorage.setItem('commander-league-admin-auth', 'true');
    const service = TestBed.inject(AdminAuthService);
    expect(service.isAdmin()).toBe(false);
  });

  it('rejects a login response that lacks account details', () => {
    const service = TestBed.inject(AdminAuthService);
    let message = '';
    service.login('admin@example.test', 'test-password').subscribe({
      error: (error: Error) => { message = error.message; },
    });
    TestBed.inject(HttpTestingController).expectOne('/api/admin/login').flush({
      authenticated: true,
      isAdmin: true,
    });

    expect(service.isAdmin()).toBe(false);
    expect(message).toContain('missing account details');
  });
});
