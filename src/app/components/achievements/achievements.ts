import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { RouterLink } from '@angular/router';

import { AchievementNotificationService } from '../../services/achievement-notification.service';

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
  selector: 'app-achievements',
  imports: [CommonModule, MatButtonModule, MatCardModule, MatChipsModule, RouterLink],
  templateUrl: './achievements.html',
  styleUrl: './achievements.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Achievements implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly notificationService = inject(AchievementNotificationService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  achievements: Achievement[] = [];
  isLoading = false;
  error = '';

  ngOnInit(): void {
    this.notificationService.observeAchievementsChanged().subscribe(() => {
      this.loadAchievements();
    });

    this.loadAchievements();
  }

  loadAchievements(): void {
    this.isLoading = true;
    this.error = '';
    this.changeDetector.markForCheck();
    console.log('Loading achievements...');

    this.http.get<Achievement[]>('/api/achievements').subscribe({
      next: (data) => {
        this.achievements = Array.isArray(data) ? data : [];
        this.isLoading = false;
        this.changeDetector.markForCheck();
        console.log('Achievements loaded:', this.achievements.length);
      },
      error: (error: unknown) => {
        console.error('Failed to load achievements:', error);
        this.isLoading = false;

        if (error instanceof HttpErrorResponse) {
          this.error = `Unable to load achievements (${error.status}).`;
        } else {
          this.error = 'Unable to load achievements right now.';
        }
        this.changeDetector.markForCheck();
      },
    });
  }

  getRarityClass(rarity: string): string {
    return `rarity-${(rarity || 'common').toLowerCase()}`;
  }
}
