import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject, combineLatest, Subscription } from 'rxjs';
import { ProfileService } from '../../../core/services/profile.service';
import { MasterDataService } from '../../../core/services/master-data.service';
import { TalentCard } from '../../../library/shared/components/talent-card/talent-card';
import { InputField, InputOption } from '../../../library/ui/components/input-field/input-field';
import { Chip } from '../../../library/ui/components/chip/chip';
import { Button } from '../../../library/ui/components/button/button';

@Component({
  selector: 'app-search-talent',
  standalone: true,
  imports: [CommonModule, FormsModule, TalentCard, InputField, Chip, Button],
  templateUrl: './search-talent.html',
  styleUrl: './search-talent.css'
})
export class SearchTalent implements OnInit, OnDestroy {
  rawFreelancers: any[] = [];
  freelancers: any[] = [];
  isLoading = false;
  isAiMatching = false;
  aiMatchingActive = false;

  // RxJS Subjects
  freelancersSource$ = new BehaviorSubject<any[]>([]);
  skillFilter$ = new BehaviorSubject<string>('all');
  experienceFilter$ = new BehaviorSubject<string>('all');
  availabilityFilter$ = new BehaviorSubject<string>('all');
  scoringRangeFilter$ = new BehaviorSubject<string>('all');
  private subscription: Subscription = new Subscription();

  // Manual Filter Options
  skillOptions: InputOption[] = [{ label: 'All Skills', value: 'all' }];
  experienceOptions: InputOption[] = [{ label: 'All Levels', value: 'all' }];
  availabilityOptions: InputOption[] = [{ label: 'All Availability', value: 'all' }];
  scoringRangeOptions: InputOption[] = [
    { label: 'All Score Ranges', value: 'all' },
    { label: '85% - 100%', value: '85-100' },
    { label: '55% - 85%', value: '55-85' },
    { label: '0% - 55%', value: '0-55' }
  ];

  // Manual Filter state
  selectedSkill = 'all';
  selectedExperience = 'all';
  selectedAvailability = 'all';
  selectedScoringRange = 'all';

  activeManualFilters: { label: string, type: string, value: string }[] = [];



  constructor(
    private profileService: ProfileService,

    private masterDataService: MasterDataService,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.setupRxJSFilters();
    this.fetchMasterData();
    this.fetchFreelancers();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  setupRxJSFilters(): void {
    this.subscription.add(
      combineLatest([
        this.freelancersSource$,
        this.skillFilter$,
        this.experienceFilter$,
        this.availabilityFilter$,
        this.scoringRangeFilter$
      ]).subscribe(([freelancers, skill, experience, availability, scoringRange]) => {
        let filtered = freelancers.map(f => ({ ...f }));
        this.activeManualFilters = [];

        if (skill !== 'all') {
          const q = skill.toLowerCase();
          this.activeManualFilters.push({ label: `Skill: ${skill}`, type: 'skill', value: skill });
          if (!this.aiMatchingActive) {
            filtered = filtered.filter(f =>
              (f.skills && Array.isArray(f.skills) && f.skills.some((s: string) => s.toLowerCase() === q)) ||
              (f.professionalHeadline && f.professionalHeadline.toLowerCase().includes(q))
            );
          }
        }

        if (experience !== 'all') {
          const q = experience.toLowerCase();
          this.activeManualFilters.push({ label: `Experience: ${experience}`, type: 'experience', value: experience });
          if (!this.aiMatchingActive) {
            filtered = filtered.filter(f => f.experienceLevel?.toLowerCase() === q);
          }
        }

        if (availability !== 'all') {
          const q = availability.toLowerCase();
          this.activeManualFilters.push({ label: `Availability: ${availability}`, type: 'availability', value: availability });
          if (!this.aiMatchingActive) {
            filtered = filtered.filter(f => {
              if (Array.isArray(f.availability)) {
                return f.availability.some((a: string) => a.toLowerCase().includes(q));
              }
              return f.availability?.toLowerCase().includes(q);
            });
          }
        }

        if (scoringRange !== 'all') {
          const rangeLabel = this.scoringRangeOptions.find(o => o.value === scoringRange)?.label || scoringRange;
          this.activeManualFilters.push({ label: `Score: ${rangeLabel}`, type: 'scoringRange', value: scoringRange });
        }

        if (this.aiMatchingActive || scoringRange !== 'all') {
          filtered = filtered.map(f => {
            const score = this.computeStaticAiMatchScore(f, skill, experience, availability);
            const category = score >= 85 ? 'Top Match' : score >= 55 ? 'Good Match' : 'Basic Match';
            return {
              ...f,
              matchPercentage: score,
              matchCategory: category
            };
          });

          if (scoringRange !== 'all') {
            const [minStr, maxStr] = scoringRange.split('-');
            const min = Number(minStr);
            const max = Number(maxStr);
            filtered = filtered.filter(f => f.matchPercentage >= min && f.matchPercentage <= max);
          }

          filtered.sort((a, b) => (b.matchPercentage ?? 0) - (a.matchPercentage ?? 0));
        }

        this.freelancers = filtered;
      })
    );
  }

  fetchMasterData(): void {
    this.masterDataService.getAllMasterData().subscribe({
      next: (res) => {
        if (res.success && res.data) {
          if (res.data['Skills']) {
            this.skillOptions = [{ label: 'All Skills', value: 'all' }, ...res.data['Skills'].map((o: any) => ({ label: o.value, value: o.key }))];
          }
          if (res.data['ExperienceLevel']) {
            this.experienceOptions = [{ label: 'All Levels', value: 'all' }, ...res.data['ExperienceLevel'].map((o: any) => ({ label: o.value, value: o.key }))];
          }
          if (res.data['Availability']) {
            this.availabilityOptions = [{ label: 'All Availability', value: 'all' }, ...res.data['Availability'].map((o: any) => ({ label: o.value, value: o.key }))];
          }
        }
      },
      error: (err) => console.error('Error fetching master data', err)
    });
  }



  fetchFreelancers(): void {
    this.isLoading = true;
    this.profileService.getAllFreelancers().subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res.success && (res.items || res.data)) {
          this.rawFreelancers = res.items || res.data;
          this.freelancersSource$.next(this.rawFreelancers);
        }
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Error fetching freelancers', err);
      }
    });
  }

  // --- Manual Filters & Static AI Smart Matching ---

  applyManualFilters(): void {
    this.aiMatchingActive = false;
    this.skillFilter$.next(this.selectedSkill);
    this.experienceFilter$.next(this.selectedExperience);
    this.availabilityFilter$.next(this.selectedAvailability);
    this.scoringRangeFilter$.next(this.selectedScoringRange);
  }

  runAiSmartMatching(): void {
    this.isAiMatching = true;
    // Static UI preview — ready to replace with Gen AI Talent Matching API call
    setTimeout(() => {
      this.aiMatchingActive = true;
      this.skillFilter$.next(this.selectedSkill);
      this.experienceFilter$.next(this.selectedExperience);
      this.availabilityFilter$.next(this.selectedAvailability);
      this.scoringRangeFilter$.next(this.selectedScoringRange);
      this.isAiMatching = false;
    }, 550);
  }

  resetManualFilters(): void {
    this.aiMatchingActive = false;
    this.selectedSkill = 'all';
    this.selectedExperience = 'all';
    this.selectedAvailability = 'all';
    this.selectedScoringRange = 'all';
    this.applyManualFilters();
  }

  removeManualFilter(filterToRemove: { label: string, type: string, value: string }): void {
    if (filterToRemove.type === 'skill') this.selectedSkill = 'all';
    else if (filterToRemove.type === 'experience') this.selectedExperience = 'all';
    else if (filterToRemove.type === 'availability') this.selectedAvailability = 'all';
    else if (filterToRemove.type === 'scoringRange') this.selectedScoringRange = 'all';

    if (this.aiMatchingActive) {
      this.skillFilter$.next(this.selectedSkill);
      this.experienceFilter$.next(this.selectedExperience);
      this.availabilityFilter$.next(this.selectedAvailability);
      this.scoringRangeFilter$.next(this.selectedScoringRange);
    } else {
      this.applyManualFilters();
    }
  }

  private computeStaticAiMatchScore(
    freelancer: any,
    skill: string,
    experience: string,
    availability: string
  ): number {
    let score = 45;

    if (skill === 'all') {
      score += 20;
    } else {
      const q = skill.toLowerCase();
      const hasExactSkill =
        Array.isArray(freelancer.skills) &&
        freelancer.skills.some((s: string) => s.toLowerCase() === q);
      const hasHeadlineMatch = freelancer.professionalHeadline?.toLowerCase().includes(q);
      score += hasExactSkill ? 28 : hasHeadlineMatch ? 18 : 0;
    }

    if (experience === 'all') {
      score += 12;
    } else if (freelancer.experienceLevel?.toLowerCase() === experience.toLowerCase()) {
      score += 15;
    }

    if (availability === 'all') {
      score += 8;
    } else {
      const q = availability.toLowerCase();
      const availMatch = Array.isArray(freelancer.availability)
        ? freelancer.availability.some((a: string) => a.toLowerCase().includes(q))
        : freelancer.availability?.toLowerCase().includes(q);
      if (availMatch) score += 10;
    }

    const successRate = Number(freelancer.jobSuccessRate);
    if (!isNaN(successRate) && successRate > 0) {
      score += Math.round((successRate / 100) * 10);
    } else {
      score += (freelancer.completedContracts || 0) > 0 ? 6 : 2;
    }

    return Math.max(15, Math.min(99, Math.round(score)));
  }




  viewProfile(id: string): void {
    this.router.navigate(['/profile'], { queryParams: { id } });
  }

  onTalentSave(talent: any): void {
    talent.isSaved = !talent.isSaved;
  }
}
