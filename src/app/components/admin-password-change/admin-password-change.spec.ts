import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { AdminAuthService } from '../../services/admin-auth.service';
import { AdminPasswordChange } from './admin-password-change';

describe('Admin account', () => {
  const auth = {
    username: signal('admin@example.test'),
    displayName: signal('Original Name'),
    updateDisplayName: vi.fn(),
    logout: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [AdminPasswordChange],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AdminAuthService, useValue: auth },
      ],
    }).compileComponents();
  });

  it('updates email, name, and password and signs out', async () => {
    const fixture = TestBed.createComponent(AdminPasswordChange);
    const http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    fixture.componentInstance.accountForm.setValue({
      email: 'new@example.test',
      displayName: ' New Name ',
      currentPassword: 'old-password',
      newPassword: 'new-password',
      confirmPassword: 'new-password',
    });

    vi.useFakeTimers();
    try {
      const request = fixture.componentInstance.onSubmit();
      const patch = http.expectOne('/api/admins/admin%40example.test');
      expect(patch.request.method).toBe('PATCH');
      expect(patch.request.body).toEqual({
        username: 'new@example.test',
        displayName: 'New Name',
        currentPassword: 'old-password',
        password: 'new-password',
      });
      patch.flush({ username: 'new@example.test', displayName: 'New Name' });
      await request;
      expect(auth.logout).toHaveBeenCalledOnce();
      vi.advanceTimersByTime(1200);
      expect(navigate).toHaveBeenCalledWith(['/admin-login']);
    } finally {
      vi.useRealTimers();
    }
    http.verify();
  });

  it('updates the display name without changing the password or signing out', async () => {
    const fixture = TestBed.createComponent(AdminPasswordChange);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    fixture.componentInstance.accountForm.patchValue({
      displayName: 'Updated Name',
      currentPassword: 'old-password',
    });
    const request = fixture.componentInstance.onSubmit();
    const patch = http.expectOne('/api/admins/admin%40example.test');
    expect(patch.request.body).toEqual({
      username: 'admin@example.test',
      displayName: 'Updated Name',
      currentPassword: 'old-password',
    });
    patch.flush({ username: 'admin@example.test', displayName: 'Updated Name' });
    await request;

    expect(auth.updateDisplayName).toHaveBeenCalledWith('Updated Name');
    expect(auth.logout).not.toHaveBeenCalled();
    expect(fixture.componentInstance.statusMessage()).toContain('updated successfully');
    http.verify();
  });

  it('keeps entered details when the current password is incorrect', async () => {
    const fixture = TestBed.createComponent(AdminPasswordChange);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    fixture.componentInstance.accountForm.patchValue({
      displayName: 'Updated Name',
      currentPassword: 'wrong-password',
    });
    const request = fixture.componentInstance.onSubmit();
    http.expectOne('/api/admins/admin%40example.test').flush(
      { error: 'Invalid credentials' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await request;

    expect(auth.logout).not.toHaveBeenCalled();
    expect(fixture.componentInstance.accountForm.controls.displayName.value).toBe('Updated Name');
    expect(fixture.componentInstance.statusMessage()).toBe('Current password is incorrect.');
    http.verify();
  });

  it('does not send mismatched passwords', async () => {
    const fixture = TestBed.createComponent(AdminPasswordChange);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    fixture.componentInstance.accountForm.patchValue({
      currentPassword: 'old-password',
      newPassword: 'new-password',
      confirmPassword: 'different-password',
    });
    await fixture.componentInstance.onSubmit();

    http.expectNone('/api/admins/admin%40example.test');
    expect(fixture.componentInstance.statusMessage()).toContain('do not match');
    http.verify();
  });
});
