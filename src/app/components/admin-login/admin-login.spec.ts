import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AdminLogin } from './admin-login';

describe('AdminLogin', () => {
  it('does not show an admin sign-up button', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminLogin],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(AdminLogin);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Admin Sign Up');
    expect(fixture.nativeElement.querySelector('[routerLink="/admin-sign-up"]')).toBeNull();
  });
});
