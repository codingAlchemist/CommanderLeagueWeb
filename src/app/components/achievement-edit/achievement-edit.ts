import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

interface Achievement {
  id: string;
  title: string;
  description: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'epic';
  category: string;
  points: number;
  reward: string;
  createdAt?: string;
}

@Component({
  selector: 'app-achievement-edit',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    RouterLink,
  ],
  templateUrl: './achievement-edit.html',
  styleUrl: './achievement-edit.scss',
})
export class AchievementEdit implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  readonly isCreating = this.route.snapshot.data['creating'] === true;
  achievementId = '';
  readonly isSubmitting = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly error = signal('');

  achievementForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    category: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    rarity: new FormControl<'common' | 'uncommon' | 'rare' | 'epic'>('common', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    points: new FormControl(5, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    reward: new FormControl('', { nonNullable: true }),
  });

  async ngOnInit(): Promise<void> {
    if (this.isCreating) {
      this.isLoading.set(false);
      return;
    }

    this.achievementId = this.route.snapshot.paramMap.get('id') ?? '';

    if (!this.achievementId) {
      this.loadError.set('Achievement not found.');
      this.isLoading.set(false);
      return;
    }

    const routeStateAchievement = history.state?.achievement as Achievement | undefined;

    if (routeStateAchievement && routeStateAchievement.id === this.achievementId) {
      this.applyAchievementToForm(routeStateAchievement);
      this.isLoading.set(false);
      return;
    }

    try {
      const achievements = await firstValueFrom(this.http.get<Achievement[]>('/api/achievements'));
      const list = Array.isArray(achievements) ? achievements : [];
      const matchingAchievement = list.find((item) => item.id === this.achievementId) ?? null;

      if (!matchingAchievement) {
        this.loadError.set('Achievement not found.');
        return;
      }

      this.applyAchievementToForm(matchingAchievement);
    } catch (error) {
      console.error('Failed to load achievement for editing:', error);
      this.loadError.set('Could not load this achievement.');
    } finally {
      this.isLoading.set(false);
    }
  }

  private applyAchievementToForm(achievement: Achievement): void {
    this.achievementForm.patchValue({
      title: achievement.title,
      description: achievement.description,
      category: achievement.category,
      rarity: achievement.rarity,
      points: achievement.points,
      reward: achievement.reward ?? '',
    });
  }

  async save(): Promise<void> {
    if (this.isSubmitting()) {
      return;
    }

    if (this.achievementForm.invalid) {
      this.achievementForm.markAllAsTouched();
      this.error.set('Please complete the required fields.');
      return;
    }

    const form = this.achievementForm.getRawValue();
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      rarity: form.rarity,
      points: Number(form.points),
      reward: form.reward.trim(),
    };

    if (
      !payload.title ||
      !payload.description ||
      !payload.category ||
      !Number.isInteger(payload.points)
    ) {
      this.error.set('Please complete the required fields and enter whole-number points.');
      return;
    }

    this.isSubmitting.set(true);
    this.error.set('');

    try {
      const request = this.isCreating
        ? this.http.post<Achievement>('/api/achievements', payload)
        : this.http.patch<Achievement>(`/api/achievements/${this.achievementId}`, payload);
      await firstValueFrom(request);
      void this.router.navigate(['/achievements']);
    } catch (error) {
      const message = this.isCreating
        ? 'Unable to create achievement.'
        : 'Unable to update achievement.';
      console.error(
        this.isCreating ? 'Failed to create achievement:' : 'Failed to update achievement:',
        error,
      );
      if (error instanceof HttpErrorResponse) {
        this.error.set(error.error?.error || message);
      } else {
        this.error.set(message);
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
