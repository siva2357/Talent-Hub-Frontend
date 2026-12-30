import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject, combineLatest, Subscription } from 'rxjs';
import { ProfileService } from '../../../core/services/profile.service';
import { MasterDataService } from '../../../core/services/master-data.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import {
  TalentMatchAvailability,
  TalentMatchExperience,
  TalentMatchItem,
  TalentMatchRequest,
  TalentMatchScoreRange
} from '../../../core/models/ai-intelligence.model';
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

  aiMatchSummary: {
    totalMatched: number;
    totalEvaluated: number;
    message: string;
  } | null = null;

  // RxJS Subjects
  freelancersSource$ = new BehaviorSubject<any[]>([]);
  aiMatchedFreelancers$ = new BehaviorSubject<any[] | null>(null);
  skillsFilter$ = new BehaviorSubject<string[]>([]);
  experienceFilter$ = new BehaviorSubject<string>('all');
  availabilityFilter$ = new BehaviorSubject<string>('all');
  scoringRangeFilter$ = new BehaviorSubject<TalentMatchScoreRange>('all');
  private subscription: Subscription = new Subscription();
  private aiMatchSub: Subscription | null = null;

  // Filter Options
  skillSuggestions: string[] = [];
  experienceOptions: InputOption[] = [{ label: 'All Levels', value: 'all' }];
  availabilityOptions: InputOption[] = [{ label: 'All Availability', value: 'all' }];
  scoringRangeOptions: InputOption[] = [
    { label: 'All Score Ranges', value: 'all' },
    { label: '85% - 100%', value: '85-100%' },
    { label: '55% - 85%', value: '55-85%' },
    { label: '0% - 55%', value: '0-55%' }
  ];

  // Filter State
  skillInput = '';
  selectedSkills: string[] = [];
  selectedExperience = 'all';
  selectedAvailability = 'all';
  selectedScoringRange: TalentMatchScoreRange = 'all';

  activeManualFilters: { label: string; type: string; value: string }[] = [];

  constructor(
    private profileService: ProfileService,
    private masterDataService: MasterDataService,
    private aiIntelligenceService: AiIntelligenceService,
    private toastService: ToastService,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.setupRxJSFilters();
    this.fetchMasterData();
    this.fetchFreelancers();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
    this.aiMatchSub?.unsubscribe();
  }

  setupRxJSFilters(): void {
    this.subscription.add(
      combineLatest([
        this.freelancersSource$,
        this.aiMatchedFreelancers$,
        this.skillsFilter$,
        this.experienceFilter$,
        this.availabilityFilter$,
        this.scoringRangeFilter$
      ]).subscribe(([freelancers, aiMatches, skills, experience, availability, scoringRange]) => {
        this.activeManualFilters = [];

        for (const skill of skills) {
          this.activeManualFilters.push({ label: `Skill: ${skill}`, type: 'skill', value: skill });
        }

        if (experience !== 'all') {
          const expLabel =
            this.experienceOptions.find(o => o.value === experience)?.label || experience;
          this.activeManualFilters.push({
            label: `Experience: ${expLabel}`,
            type: 'experience',
            value: experience
          });
        }

        if (availability !== 'all') {
          const availLabel =
            this.availabilityOptions.find(o => o.value === availability)?.label || availability;
          this.activeManualFilters.push({
            label: `Availability: ${availLabel}`,
            type: 'availability',
            value: availability
          });
        }

        if (scoringRange !== 'all') {
          const rangeLabel =
            this.scoringRangeOptions.find(o => o.value === scoringRange)?.label || scoringRange;
          this.activeManualFilters.push({
            label: `Score: ${rangeLabel}`,
            type: 'scoringRange',
            value: scoringRange
          });
        }

        if (this.aiMatchingActive && aiMatches !== null) {
          this.freelancers = aiMatches;
          return;
        }

        let filtered = freelancers.map(f => ({ ...f }));

        if (skills.length > 0) {
          const queries = skills.map(s => s.toLowerCase());
          filtered = filtered.filter(f =>
            queries.some(q =>
              (Array.isArray(f.skills) &&
                f.skills.some((s: string) => s.toLowerCase().includes(q))) ||
              (f.professionalHeadline && f.professionalHeadline.toLowerCase().includes(q))
            )
          );
        }

        if (experience !== 'all') {
          const q = experience.toLowerCase();
          filtered = filtered.filter(f => f.experienceLevel?.toLowerCase() === q);
        }

        if (availability !== 'all') {
          const q = availability.toLowerCase();
          filtered = filtered.filter(f => {
            if (Array.isArray(f.availability)) {
              return f.availability.some((a: string) => a.toLowerCase().includes(q));
            }
            return f.availability?.toLowerCase().includes(q);
          });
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
            this.mergeSkillSuggestions(res.data['Skills'].map((o: any) => o.value));
          }
          if (res.data['ExperienceLevel']) {
            this.experienceOptions = [
              { label: 'All Levels', value: 'all' },
              ...res.data['ExperienceLevel'].map((o: any) => ({ label: o.value, value: o.key }))
            ];
          }
          if (res.data['Availability']) {
            this.availabilityOptions = [
              { label: 'All Availability', value: 'all' },
              ...res.data['Availability'].map((o: any) => ({ label: o.value, value: o.key }))
            ];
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

          const extractedSkills: string[] = [];
          for (const f of this.rawFreelancers) {
            if (Array.isArray(f.skills)) {
              extractedSkills.push(...f.skills);
            }
          }
          this.mergeSkillSuggestions(extractedSkills);
        }
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Error fetching freelancers', err);
      }
    });
  }

  // --- Multi-Skill Input Helpers ---

  get pendingSkills(): string[] {
    const appliedLower = new Set(this.skillsFilter$.value.map(s => s.toLowerCase()));
    return this.selectedSkills.filter(s => !appliedLower.has(s.toLowerCase()));
  }

  removePendingSkill(skill: string): void {
    this.selectedSkills = this.selectedSkills.filter(
      s => s.toLowerCase() !== skill.toLowerCase()
    );
  }

  addSkillsFromInput(): void {
    const raw = (this.skillInput || '').trim();
    if (!raw) return;

    const parts = raw
      .split(',')
      .map(part => part.trim())
      .filter(Boolean);

    const existingLower = new Set(this.selectedSkills.map(s => s.toLowerCase()));
    for (const part of parts) {
      if (!existingLower.has(part.toLowerCase())) {
        this.selectedSkills = [...this.selectedSkills, part];
        existingLower.add(part.toLowerCase());
      }
    }

    this.skillInput = '';
  }

  onSkillInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.addSkillsFromInput();
    }
  }

  private mergeSkillSuggestions(skills: string[]): void {
    const merged = new Map<string, string>();
    for (const s of [...this.skillSuggestions, ...skills]) {
      const cleaned = String(s || '').trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!merged.has(key)) {
        merged.set(key, cleaned);
      }
    }
    this.skillSuggestions = Array.from(merged.values()).sort((a, b) => a.localeCompare(b));
  }

  // --- Manual Filters & Live AI Smart Matching ---

  applyManualFilters(): void {
    this.addSkillsFromInput();

    if (this.selectedScoringRange !== 'all') {
      this.runAiSmartMatching();
      return;
    }

    this.aiMatchSub?.unsubscribe();
    this.isAiMatching = false;
    this.aiMatchingActive = false;
    this.aiMatchSummary = null;
    this.aiMatchedFreelancers$.next(null);

    this.skillsFilter$.next([...this.selectedSkills]);
    this.experienceFilter$.next(this.selectedExperience);
    this.availabilityFilter$.next(this.selectedAvailability);
    this.scoringRangeFilter$.next(this.selectedScoringRange);
  }

  runAiSmartMatching(): void {
    this.addSkillsFromInput();
    this.aiMatchSub?.unsubscribe();
    this.isAiMatching = true;

    const payload: TalentMatchRequest = {
      skills: [...this.selectedSkills],
      score_range: this.selectedScoringRange || 'all',
      top_k: 10
    };

    const mappedExperience = this.mapExperienceForAi(this.selectedExperience);
    if (mappedExperience) {
      payload.experience = mappedExperience;
    }

    const mappedAvailability = this.mapAvailabilityForAi(this.selectedAvailability);
    if (mappedAvailability) {
      payload.availability = mappedAvailability;
    }

    this.aiMatchSub = this.aiIntelligenceService.talentMatching(payload).subscribe({
      next: (response) => {
        const data = response?.data;
        const matches = data?.matches || [];

        const mappedCards = matches.map((item) => this.mapMatchToTalentCard(item));

        this.aiMatchingActive = true;
        this.aiMatchSummary = {
          totalMatched: data?.total_matched ?? mappedCards.length,
          totalEvaluated: data?.total_evaluated ?? mappedCards.length,
          message:
            response?.message ||
            `Found ${mappedCards.length} matched freelancer(s)`
        };

        this.aiMatchedFreelancers$.next(mappedCards);
        this.skillsFilter$.next([...this.selectedSkills]);
        this.experienceFilter$.next(this.selectedExperience);
        this.availabilityFilter$.next(this.selectedAvailability);
        this.scoringRangeFilter$.next(this.selectedScoringRange);
        this.isAiMatching = false;

        this.toastService.show(this.aiMatchSummary.message, 'success');
      },
      error: (err) => {
        this.isAiMatching = false;
        const serviceErr = this.aiIntelligenceService.extractError(err);
        this.toastService.show(serviceErr.message, 'error');
      }
    });
  }

  clearAiMatching(): void {
    this.aiMatchSub?.unsubscribe();
    this.isAiMatching = false;
    this.aiMatchingActive = false;
    this.aiMatchSummary = null;
    this.aiMatchedFreelancers$.next(null);
    this.selectedScoringRange = 'all';
    this.scoringRangeFilter$.next('all');
  }

  resetManualFilters(): void {
    this.aiMatchSub?.unsubscribe();
    this.isAiMatching = false;
    this.aiMatchingActive = false;
    this.aiMatchSummary = null;
    this.aiMatchedFreelancers$.next(null);
    this.skillInput = '';
    this.selectedSkills = [];
    this.selectedExperience = 'all';
    this.selectedAvailability = 'all';
    this.selectedScoringRange = 'all';
    this.applyManualFilters();
  }

  removeManualFilter(filterToRemove: { label: string; type: string; value: string }): void {
    if (filterToRemove.type === 'skill') {
      this.selectedSkills = this.selectedSkills.filter(
        s => s.toLowerCase() !== filterToRemove.value.toLowerCase()
      );
    } else if (filterToRemove.type === 'experience') {
      this.selectedExperience = 'all';
    } else if (filterToRemove.type === 'availability') {
      this.selectedAvailability = 'all';
    } else if (filterToRemove.type === 'scoringRange') {
      this.selectedScoringRange = 'all';
    }

    if (this.aiMatchingActive) {
      this.runAiSmartMatching();
    } else {
      this.applyManualFilters();
    }
  }

  private mapExperienceForAi(value: string): TalentMatchExperience | null {
    const normalized = (value || '').toLowerCase();
    if (normalized === 'entry' || normalized === 'beginner') return 'beginner';
    if (normalized === 'intermediate') return 'intermediate';
    if (normalized === 'expert') return 'expert';
    return null;
  }

  private mapAvailabilityForAi(value: string): TalentMatchAvailability | null {
    const normalized = (value || '').toLowerCase();
    if (normalized === 'full_time') return 'full_time';
    if (normalized === 'part_time') return 'part_time';
    return null;
  }

  private mapMatchToTalentCard(match: TalentMatchItem): any {
    const existing = this.rawFreelancers.find(
      f => f._id === match.freelancer_id || f.userId === match.user_id
    );

    const matchPercentage = Math.round(match.match_score ?? 0);
    const matchCategory =
      matchPercentage >= 85
        ? 'Top Match'
        : matchPercentage >= 55
          ? 'Good Match'
          : 'Basic Match';

    return {
      ...(existing || {}),
      _id: existing?._id || match.freelancer_id,
      userId: existing?.userId || match.user_id,
      fullName: existing?.fullName || match.full_name,
      email: existing?.email || match.email,
      profilePhoto: existing?.profilePhoto || match.profile_photo,
      country: existing?.country || match.country,
      city: existing?.city || match.city,
      state: existing?.state || match.state,
      skills: existing?.skills?.length ? existing.skills : (match.skills || []),
      availability: existing?.availability?.length ? existing.availability : (match.availability || []),
      experienceLevel: existing?.experienceLevel || match.experience_level,
      activeContracts: existing?.activeContracts ?? match.active_contracts ?? 0,
      completedContracts: existing?.completedContracts ?? match.completed_contracts ?? 0,
      isSaved: existing?.isSaved ?? false,
      status: existing?.status || 'active',
      matchPercentage,
      matchCategory,
      matchReasoning: match.match_reason,
      matchRank: match.rank,
      matchedSkills: match.matched_skills || [],
      missingSkills: match.missing_skills || [],
      talentScore: match.talent_score,
      scoreBucket: match.score_bucket
    };
  }

  viewProfile(id: string): void {
    this.router.navigate(['/profile'], { queryParams: { id } });
  }

  onTalentSave(talent: any): void {
    talent.isSaved = !talent.isSaved;
  }
}
