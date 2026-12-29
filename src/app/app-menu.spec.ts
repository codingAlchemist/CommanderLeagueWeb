import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';
import { AdminAuthService } from './services/admin-auth.service';

describe('admin navigation', () => {
  it('shows Admin Login only while signed out', async () => {
    const isAdmin = signal(false);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: AdminAuthService, useValue: { isAdmin, logout: () => isAdmin.set(false) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Admin Login');
    expect(fixture.nativeElement.textContent).not.toContain('Logout');
    expect(fixture.nativeElement.textContent).not.toContain('Account');

    isAdmin.set(true);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).not.toContain('Admin Login');
    expect(fixture.nativeElement.textContent).toContain('Logout');
    expect(fixture.nativeElement.textContent).toContain('Account');

    isAdmin.set(false);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Admin Login');
  });
});
