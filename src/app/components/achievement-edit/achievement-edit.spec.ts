import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';

import { AchievementEdit } from './achievement-edit';

describe('AchievementEdit', () => {
  const achievement = {
    id: 'ach-001',
    title: 'First Blood',
    description: 'Win a game.',
    category: 'victory',
    rarity: 'common',
    points: 5,
    reward: 'A treasure.',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AchievementEdit],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: {}, paramMap: convertToParamMap({ id: achievement.id }) } },
        },
      ],
    }).compileComponents();
  });

  it('renders the loaded achievement without another user interaction', async () => {
    const fixture = TestBed.createComponent(AchievementEdit);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading achievement');

    http.expectOne('/api/achievements').flush([achievement]);
    await Promise.resolve();
    await fixture.whenStable();

    const title = fixture.nativeElement.querySelector('input[formControlName="title"]');
    expect(title?.value).toBe(achievement.title);
    expect(fixture.nativeElement.querySelector('input[formControlName="reward"]')?.value).toBe(
      achievement.reward,
    );
    http.verify();
  });

  it('renders an error when the requested achievement is missing', async () => {
    const fixture = TestBed.createComponent(AchievementEdit);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/achievements').flush([]);
    await Promise.resolve();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Achievement not found.');
    http.verify();
  });

  it('keeps the form visible and shows an error when saving fails', async () => {
    const fixture = TestBed.createComponent(AchievementEdit);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/achievements').flush([achievement]);
    await Promise.resolve();
    await fixture.whenStable();

    const save = fixture.componentInstance.save();
    http.expectOne('/api/achievements/ach-001').flush(
      { error: 'Unable to update achievement.' },
      { status: 500, statusText: 'Server Error' },
    );
    await save;
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('form')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Unable to update achievement.');
    http.verify();
  });

  it('creates an achievement and navigates back after saving', async () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { data: { creating: true }, paramMap: convertToParamMap({}) } },
    });
    const fixture = TestBed.createComponent(AchievementEdit);
    const http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Add Achievement');
    http.expectNone('/api/achievements');
    fixture.componentInstance.achievementForm.setValue({
      title: ' New achievement ',
      description: ' Win a game. ',
      category: ' victory ',
      rarity: 'rare',
      points: 12,
      reward: ' A treasure. ',
    });

    const save = fixture.componentInstance.save();
    const request = http.expectOne('/api/achievements');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      title: 'New achievement',
      description: 'Win a game.',
      category: 'victory',
      rarity: 'rare',
      points: 12,
      reward: 'A treasure.',
    });
    request.flush({ ...achievement, id: 'ach-002' });
    await save;

    expect(navigate).toHaveBeenCalledWith(['/achievements']);
    http.verify();
  });

  it('keeps the creation form available when the request fails', async () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { data: { creating: true }, paramMap: convertToParamMap({}) } },
    });
    const fixture = TestBed.createComponent(AchievementEdit);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    fixture.componentInstance.achievementForm.setValue({
      title: 'New achievement',
      description: 'Win a game.',
      category: 'victory',
      rarity: 'common',
      points: 5,
      reward: '',
    });

    const save = fixture.componentInstance.save();
    http.expectOne('/api/achievements').flush(
      { error: 'Creation failed.' },
      { status: 500, statusText: 'Server Error' },
    );
    await save;
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('form')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Creation failed.');
    expect(fixture.componentInstance.achievementForm.controls.title.value).toBe('New achievement');
    http.verify();
  });

  it('does not submit invalid achievement details', async () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { data: { creating: true }, paramMap: convertToParamMap({}) } },
    });
    const fixture = TestBed.createComponent(AchievementEdit);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    fixture.componentInstance.achievementForm.setValue({
      title: '  ',
      description: 'Win a game.',
      category: 'victory',
      rarity: 'common',
      points: 1.5,
      reward: '',
    });

    await fixture.componentInstance.save();
    await fixture.whenStable();

    http.expectNone('/api/achievements');
    expect(fixture.nativeElement.textContent).toContain('Please complete the required fields');
    http.verify();
  });
});
