import { Component, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { AdminAuthService } from '../../services/admin-auth.service';

@Component({
  selector: 'app-admin-password-change',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
  ],
  templateUrl: './admin-password-change.html',
  styleUrl: './admin-password-change.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPasswordChange {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly adminAuthService = inject(AdminAuthService);

  isSubmitting = signal(false);
  statusMessage = signal('');
  showCurrentPassword = signal(false);
  showNewPassword = signal(false);

  accountForm = new FormGroup({
    email: new FormControl(this.adminAuthService.username() ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    displayName: new FormControl(this.adminAuthService.displayName(), {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    currentPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    newPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.minLength(8)],
    }),
    confirmPassword: new FormControl('', {
      nonNullable: true,
    }),
  });

  toggleCurrentPasswordVisibility(): void {
    this.showCurrentPassword.update((value) => !value);
  }

  toggleNewPasswordVisibility(): void {
    this.showNewPassword.update((value) => !value);
  }

  async onSubmit(): Promise<void> {
    if (this.isSubmitting()) {
      return;
    }

    if (this.accountForm.invalid) {
      this.accountForm.markAllAsTouched();
      this.statusMessage.set('Please complete the required fields with valid information.');
      return;
    }

    const { email, displayName, currentPassword, newPassword, confirmPassword } =
      this.accountForm.getRawValue();
    const username = this.adminAuthService.username();

    if (!username) {
      this.statusMessage.set('Please sign in again to update your account.');
      return;
    }

    if (newPassword !== confirmPassword) {
      this.statusMessage.set('New password and confirmation do not match.');
      return;
    }

    if (!displayName.trim()) {
      this.statusMessage.set('Account name is required.');
      return;
    }

    this.isSubmitting.set(true);
    this.statusMessage.set('');

    try {
      const result = await firstValueFrom(
        this.http.patch<{ username: string; displayName: string }>(
          `/api/admins/${encodeURIComponent(username)}`,
          {
            username: email.trim(),
            displayName: displayName.trim(),
            currentPassword,
            ...(newPassword ? { password: newPassword } : {}),
          },
        ),
      );

      if (typeof result.username !== 'string' || typeof result.displayName !== 'string') {
        throw new Error('Invalid account update response');
      }

      this.accountForm.controls.currentPassword.reset();
      this.accountForm.controls.newPassword.reset();
      this.accountForm.controls.confirmPassword.reset();
      if (result.username !== username || newPassword) {
        this.adminAuthService.logout();
        this.statusMessage.set('Account updated. Please sign in again.');
        setTimeout(() => {
          void this.router.navigate(['/admin-login']);
        }, 1200);
      } else {
        this.adminAuthService.updateDisplayName(result.displayName);
        this.accountForm.controls.displayName.setValue(result.displayName);
        this.statusMessage.set('Account updated successfully.');
      }
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.statusMessage.set('Current password is incorrect.');
      } else if (error instanceof HttpErrorResponse && error.status === 400) {
        this.statusMessage.set(error.error?.error || 'Invalid account data.');
      } else if (error instanceof HttpErrorResponse && error.status === 409) {
        this.statusMessage.set('The email is already in use or the account changed. Please retry.');
      } else {
        this.statusMessage.set('Failed to update account. Please try again later.');
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
