import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Achievements } from './achievements';

describe('Achievements', () => {
  it('offers creation and renders achievements after loading', async () => {
    await TestBed.configureTestingModule({
      imports: [Achievements],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Achievements);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href="/achievements/new"]')).toBeTruthy();
    http.expectOne('/api/achievements').flush([
      {
        id: 'ach-001',
        title: 'New achievement',
        description: 'Win a game.',
        rarity: 'common',
        category: 'victory',
        points: 5,
        reward: 'A treasure.',
      },
    ]);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('New achievement');
    http.verify();
  });
});
