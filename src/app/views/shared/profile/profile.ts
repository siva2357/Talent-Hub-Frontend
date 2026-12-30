import { Component, OnDestroy, OnInit, inject, HostListener } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import { ProfileService } from '../../../core/services/profile.service';
import { TokenService } from '../../../core/services/token.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import {
  FreelancerFinancialReportData,
  TrustScoreResponseData
} from '../../../core/models/ai-intelligence.model';
import { StatCard } from '../../../library/shared/components/stat-card/stat-card';
import { StatCardData } from '../../../core/models/ui.model';
import { Badge } from '../../../library/ui/components/badge/badge';
import { Chip } from '../../../library/ui/components/chip/chip';
import { Loader } from '../../../library/ui/components/loader/loader';
import { Alert } from '../../../library/ui/components/alert/alert';
import { Button } from '../../../library/ui/components/button/button';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, RouterLink, StatCard, Badge, Chip, Loader, Alert, Button],
  templateUrl: './profile.html',
  styleUrl: './profile.css'
})
export class Profile implements OnInit, OnDestroy {
  private profileService = inject(ProfileService);
  private tokenService = inject(TokenService);
  private aiIntelligenceService = inject(AiIntelligenceService);
  private toastService = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);

  viewerRole: string = '';
  role: string = '';
  userData: any = null;
  profileData: any = null;
  contracts: any[] = [];
  diaries: any[] = [];
  portfolio: any[] = [];
  selectedPortfolio: any = null;
  selectedMediaIndex: number = 0;

  metrics: { active: number, completed: number, jobSuccess: number, hiringRisk: string } = {
    active: 0,
    completed: 0,
    jobSuccess: 0,
    hiringRisk: 'Low'
  };

  get clientStats(): StatCardData[] {
    return [
      {
        title: 'Total Contracts',
        value: this.profileData?.metrics?.totalContracts ?? 0,
        icon: 'bi bi-file-earmark-text'
      },
      {
        title: 'Completed Contracts',
        value: this.profileData?.metrics?.completedContracts ?? 0,
        icon: 'bi bi-check-circle'
      },
      {
        title: 'Active Contracts',
        value: this.profileData?.metrics?.activeContracts ?? 0,
        icon: 'bi bi-activity'
      },
      {
        title: 'Total Spent',
        value: '₹' + (this.profileData?.metrics?.totalSpent ?? 0),
        icon: 'bi bi-wallet2'
      }
    ];
  }

  get freelancerStats(): StatCardData[] {
    return [
      {
        title: 'Active Contracts',
        value: this.metrics.active,
        icon: 'bi bi-activity'
      },
      {
        title: 'Completed Contracts',
        value: this.metrics.completed,
        icon: 'bi bi-check2-square'
      },
      {
        title: 'Job Success',
        value: `${this.metrics.jobSuccess}%`,
        icon: 'bi bi-graph-up-arrow'
      },
      {
        title: 'Hiring Risk',
        value: this.metrics.hiringRisk,
        icon: 'bi bi-shield-check'
      }
    ];
  }

  isLoading: boolean = true;
  error: string = '';
  isPublicView: boolean = false;
  targetUserId: string = '';

  // On-demand Freelancer AI Trust Score state (triggered only on button click)
  trustScoreData: TrustScoreResponseData | null = null;
  isLoadingTrustScore: boolean = false;
  isRefreshingRisk: boolean = false;
  trustScoreError: string | null = null;
  private trustScoreSub: Subscription | null = null;

  // On-demand Freelancer AI Finance Metrics state (reuses getFreelancerFinancialReport)
  aiFinanceReport: FreelancerFinancialReportData | null = null;
  isLoadingFinanceAi: boolean = false;
  isRefreshingFinanceAi: boolean = false;
  financeAiError: string | null = null;
  private financeAiSub: Subscription | null = null;

  fromParam: string = '';
  contractIdParam: string = '';
  backButtonText: string = 'Back';
  backUrl: string = '/dashboard';

  ngOnDestroy(): void {
    this.trustScoreSub?.unsubscribe();
    this.financeAiSub?.unsubscribe();
  }

  get liveTrustGauge(): {
    score: number;
    outOf: number;
    colorHex: string;
    badgeClass: string;
    arcLength: number;
    dashOffset: number;
    dotX: number;
    dotY: number;
    signals: { label: string; value: string; statusClass: string }[];
    categoryScores: { label: string; score: number }[];
  } | null {
    const data = this.trustScoreData;
    if (!data) return null;

    const outOf = data.out_of || 100;
    const score = Math.max(0, Math.min(outOf, Math.round(data.trust_score ?? 0)));
    const ratio = outOf > 0 ? score / outOf : 0;

    const colorHex = this.resolveRiskColorHex(data.color, score);
    const badgeClass = this.resolveRiskBadgeClass(data.color, score);

    const arcLength = 257.61;
    const dashOffset = +(arcLength * (1 - ratio)).toFixed(2);
    const angle = Math.PI * (1 - ratio);
    const dotX = +(110 + 82 * Math.cos(angle)).toFixed(1);
    const dotY = +(108 - 82 * Math.sin(angle)).toFixed(1);

    const signalsList = [
      data.signals?.delivery_track_record,
      data.signals?.profile_and_verification,
      data.signals?.ai_hiring_confidence
    ]
      .filter((s): s is NonNullable<typeof s> => !!s)
      .map(s => ({
        label: s.label,
        value: s.value,
        statusClass: this.resolveSignalStatusClass(s.status)
      }));

    const catScores = data.category_scores
      ? [
          { label: 'Quality of Work', score: Math.round(data.category_scores.quality_of_work) },
          { label: 'Requirements & Deliverables', score: Math.round(data.category_scores.requirements_and_deliverables) },
          { label: 'Communication', score: Math.round(data.category_scores.communication) },
          { label: 'Timeliness', score: Math.round(data.category_scores.timeliness) },
          { label: 'Professionalism', score: Math.round(data.category_scores.behavior_and_professionalism) }
        ].filter(item => !isNaN(item.score) && item.score > 0)
      : [];

    return {
      score,
      outOf,
      colorHex,
      badgeClass,
      arcLength,
      dashOffset,
      dotX,
      dotY,
      signals: signalsList,
      categoryScores: catScores
    };
  }

  resolveRiskColorHex(color?: string, score: number = 0): string {
    const c = (color || '').toLowerCase();
    if (c === 'green') return '#16a34a';
    if (c === 'amber' || c === 'yellow' || c === 'orange') return '#d97706';
    if (c === 'red') return '#dc2626';
    if (score >= 85) return '#16a34a';
    if (score >= 55) return '#d97706';
    return '#dc2626';
  }

  private resolveRiskBadgeClass(color?: string, score: number = 0): string {
    const c = (color || '').toLowerCase();
    if (c === 'green' || (!c && score >= 85)) return 'risk-low';
    if (c === 'amber' || c === 'yellow' || c === 'orange' || (!c && score >= 55)) return 'risk-med';
    return 'risk-high';
  }

  private resolveSignalStatusClass(status?: string): string {
    const s = (status || '').toLowerCase();
    if (s === 'positive' || s === 'good' || s === 'success') return 'text-success';
    if (s === 'warning' || s === 'medium') return 'text-warning-dark';
    if (s === 'negative' || s === 'danger' || s === 'high') return 'text-danger';
    return 'text-secondary';
  }

  triggerTrustScore(): void {
    this.loadFreelancerTrustScore(!!this.trustScoreData);
  }

  refreshHiringRisk(): void {
    this.loadFreelancerTrustScore(true);
  }

  private loadFreelancerTrustScore(isRefresh: boolean): void {
    const freelancerId =
      this.userData?._id ||
      this.profileData?.userId ||
      this.targetUserId ||
      this.aiIntelligenceService.resolveUserId();

    if (!freelancerId) {
      this.toastService.show('Unable to determine freelancer ID for Trust Score.', 'warning');
      return;
    }

    const contractIdsSet = new Set<string>();
    for (const d of this.diaries || []) {
      const cid = d?.contractId?._id || d?.contractId || d?._id;
      if (cid) contractIdsSet.add(String(cid));
    }
    for (const c of this.contracts || []) {
      const cid = c?._id || c?.contractId;
      if (cid) contractIdsSet.add(String(cid));
    }

    const contractIds = Array.from(contractIdsSet);

    this.trustScoreSub?.unsubscribe();
    this.trustScoreError = null;

    if (isRefresh) {
      this.isRefreshingRisk = true;
    } else {
      this.isLoadingTrustScore = true;
    }

    this.trustScoreSub = this.aiIntelligenceService
      .computeFreelancerTrustScore({
        freelancer_id: String(freelancerId),
        contract_ids: contractIds
      })
      .subscribe({
        next: (response) => {
          this.isLoadingTrustScore = false;
          this.isRefreshingRisk = false;

          if (response?.success && response?.data) {
            this.trustScoreData = response.data;
            if (response.data.risk_level) {
              this.metrics.hiringRisk = response.data.risk_level.replace(/\s*Risk$/i, '').trim() || this.metrics.hiringRisk;
            }
            this.toastService.show(
              response.message || `Computed AI Trust Score: ${response.data.trust_score}/${response.data.out_of}`,
              'success'
            );
          }
        },
        error: (err) => {
          this.isLoadingTrustScore = false;
          this.isRefreshingRisk = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.trustScoreError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  // Financial Analytics stats with dummy fallback values for demo (ready for live finance summary API)
  get financialAnalyticsStats(): { label: string; value: number; sub: string; valueClass: string; icon: string }[] {
    const m = this.profileData?.metrics || {};

    if (this.role === 'client') {
      const funded = Number(m.totalFunded) || 45000;
      const spent = Number(m.totalSpent) || 30000;
      const fees = Math.round(spent * 0.1) || 3000;
      const escrow = Number(m.escrowBalance) || 10000;
      const pending = Math.max(0, funded - spent - escrow - fees) || 2000;
      const available = Number(m.availableBalance) || 5000;

      return [
        { label: 'Total Funded', value: funded, sub: 'All-time deposits', valueClass: 'text-dark', icon: 'bi-bank' },
        { label: 'Total Spent', value: spent, sub: 'Released to talent', valueClass: 'text-dark', icon: 'bi-cash-stack' },
        { label: 'Taxes & Fees', value: fees, sub: '10% platform & GST', valueClass: 'text-danger', icon: 'bi-receipt' },
        { label: 'Escrow Locked', value: escrow, sub: 'Active milestones', valueClass: 'text-warning-dark', icon: 'bi-shield-lock' },
        { label: 'Pending Release', value: pending, sub: 'Awaiting approval', valueClass: 'text-secondary', icon: 'bi-hourglass-split' },
        { label: 'Available Balance', value: available, sub: 'Ready to fund', valueClass: 'text-primary', icon: 'bi-wallet2' }
      ];
    }

    const grossEarned = Number(m.totalEarnings) || 30000;
    const taxesAndFees = Math.round(grossEarned * 0.075) || 2250;
    const netEarned = Math.max(0, grossEarned - taxesAndFees);
    const withdrawn = Number(m.localWithdrawals) || 15000;
    const pendingPayout = 4500;
    const available = Number(m.availableBalance) || Math.max(0, netEarned - withdrawn - pendingPayout) || 8250;

    return [
      { label: 'Gross Earned', value: grossEarned, sub: 'Before deductions', valueClass: 'text-dark', icon: 'bi-graph-up-arrow' },
      { label: 'Net Earned', value: netEarned, sub: 'After fees & tax', valueClass: 'text-success', icon: 'bi-currency-rupee' },
      { label: 'Taxes & Fees', value: taxesAndFees, sub: '7.5% platform & TDS', valueClass: 'text-danger', icon: 'bi-receipt' },
      { label: 'Withdrawn', value: withdrawn, sub: 'Transferred to bank', valueClass: 'text-dark', icon: 'bi-bank' },
      { label: 'Pending Payout', value: pendingPayout, sub: 'In processing', valueClass: 'text-warning-dark', icon: 'bi-clock-history' },
      { label: 'Available Balance', value: available, sub: 'Ready to withdraw', valueClass: 'text-primary', icon: 'bi-wallet2' }
    ];
  }

  // =========================================================
  // AI FINANCE METRICS (FREELANCER PROFILE — ON-DEMAND TRIGGER)
  // Reuses GET /api/v1/agents/th/financial-report
  // =========================================================

  triggerFinanceAi(): void {
    this.loadFinanceAiReport(!!this.aiFinanceReport);
  }

  refreshFinanceAi(): void {
    this.loadFinanceAiReport(true);
  }

  private loadFinanceAiReport(isRefresh: boolean): void {
    this.financeAiSub?.unsubscribe();
    this.financeAiError = null;

    if (isRefresh) {
      this.isRefreshingFinanceAi = true;
    } else {
      this.isLoadingFinanceAi = true;
    }

    this.financeAiSub = this.aiIntelligenceService
      .getFreelancerFinancialReport()
      .subscribe({
        next: (response) => {
          this.isLoadingFinanceAi = false;
          this.isRefreshingFinanceAi = false;
          if (response?.success && response?.data) {
            this.aiFinanceReport = response.data;
            this.toastService.show(
              response.message || 'Freelancer AI finance metrics generated.',
              'success'
            );
          }
        },
        error: (err) => {
          this.isLoadingFinanceAi = false;
          this.isRefreshingFinanceAi = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.financeAiError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  getFinanceScoreTierClass(progressPercent: number): string {
    if (progressPercent >= 80) return 'risk-low';
    if (progressPercent >= 40) return 'finance-tier-mid';
    return 'risk-med';
  }

  get canViewPortfolioDetails(): boolean {
    return this.viewerRole === 'client' || (this.isPublicView && this.viewerRole !== 'freelancer');
  }

  ngOnInit() {
    this.viewerRole = this.tokenService.getRole()?.toLowerCase() || '';

    combineLatest([this.route.params, this.route.queryParams]).subscribe(([params, queryParams]) => {
      const targetId = params['id'] || queryParams['id'];
      this.targetUserId = targetId || '';
      this.fromParam = queryParams['from'] || '';
      this.contractIdParam = queryParams['contractId'] || '';

      // Reset on-demand AI cards when switching profiles
      this.trustScoreSub?.unsubscribe();
      this.trustScoreData = null;
      this.trustScoreError = null;
      this.isLoadingTrustScore = false;
      this.isRefreshingRisk = false;

      this.financeAiSub?.unsubscribe();
      this.aiFinanceReport = null;
      this.financeAiError = null;
      this.isLoadingFinanceAi = false;
      this.isRefreshingFinanceAi = false;

      if (targetId) {
        this.isPublicView = true;
        this.loadProfileData(targetId);
      } else {
        this.isPublicView = false;
        this.loadProfileData();
      }
    });
  }

  loadProfileData(id?: string) {
    this.isLoading = true;

    const request = id ? this.profileService.getProfileById(id) : this.profileService.getMyProfile();

    request.subscribe({
      next: (res: any) => {
        if (res.success) {
          this.userData = res.user;
          this.profileData = res.profile;
          this.contracts = res.contracts || [];
          this.diaries = res.diaries || [];
          this.portfolio = res.portfolio || [];

          if (this.userData?.role) {
            this.role = this.userData.role.toLowerCase();
          } else if (!id) {
            this.role = this.viewerRole;
          }

          // Compute freelancer metrics
          const completed = this.diaries.filter((d: any) => d.status === 'completed' || d.status === 'closed').length;
          const active = this.diaries.filter((d: any) => d.status === 'active' || d.status === 'in progress' || d.status === 'open').length;
          const total = completed + active;
          const jobSuccess = total > 0 ? Math.round((completed / total) * 100) : 0;

          let hiringRisk = 'Medium';
          if (total === 0) {
            hiringRisk = 'Medium';
          } else if (jobSuccess >= 85) {
            hiringRisk = 'Low';
          } else if (jobSuccess >= 60) {
            hiringRisk = 'Medium';
          } else {
            hiringRisk = 'High';
          }

          this.metrics = { active, completed, jobSuccess, hiringRisk };

          // Compute client metrics if viewing client and not provided
          if (this.role === 'client') {
            const totalContracts = this.contracts.length;
            const completedContracts = this.contracts.filter(c => c.status === 'completed').length;
            const activeContracts = this.contracts.filter(c => c.status === 'in progress' || c.status === 'active' || c.status === 'open').length;
            const totalSpent = this.contracts.reduce((acc, c) => acc + (c.spent || c.estimatedBudget || 0), 0);

            if (!this.profileData) {
              this.profileData = {};
            }
            if (!this.profileData.metrics) {
              this.profileData.metrics = {
                totalContracts,
                completedContracts,
                activeContracts,
                totalSpent
              };
            }
          }

          this.updateNavigation();
        }
        this.isLoading = false;
      },
      error: (err: any) => {
        console.error('Error fetching profile:', err);
        this.error = 'Failed to load profile data.';
        this.isLoading = false;
      }
    });
  }

  updateNavigation() {
    const viewer = this.viewerRole;
    const profileRole = this.role;
    const from = this.fromParam;

    if (viewer === 'admin') {
      if (profileRole === 'client' || from === 'client-management') {
        this.backButtonText = 'Back to Client Management';
        this.backUrl = '/client-management';
      } else if (profileRole === 'freelancer' || from === 'freelancer-management') {
        this.backButtonText = 'Back to Freelancer Management';
        this.backUrl = '/freelancer-management';
      } else {
        this.backButtonText = 'Back to Dashboard';
        this.backUrl = '/dashboard';
      }
    } else if (viewer === 'client') {
      if (this.isPublicView) {
        if (from === 'search-talent') {
          this.backButtonText = 'Back to Search Talent';
          this.backUrl = '/search-talent';
        } else if (from === 'applicants') {
          this.backButtonText = 'Back to Applicants';
          this.backUrl = this.contractIdParam ? `/applicants/${this.contractIdParam}` : '/manage-contract';
        } else {
          this.backButtonText = 'Back to Search';
          this.backUrl = '/search-talent';
        }
      } else {
        this.backButtonText = 'Back to Dashboard';
        this.backUrl = '/dashboard';
      }
    } else if (viewer === 'freelancer') {
      this.backButtonText = 'Back to Dashboard';
      this.backUrl = '/dashboard';
    } else {
      this.backButtonText = 'Back';
      this.backUrl = '/dashboard';
    }
  }

  goBack() {
    if (this.fromParam === 'applicants' && this.contractIdParam) {
      this.router.navigate(['/applicants', this.contractIdParam]);
    } else if (this.fromParam && this.backUrl) {
      this.router.navigateByUrl(this.backUrl);
    } else if (window.history.length > 1) {
      this.location.back();
    } else {
      this.router.navigateByUrl(this.backUrl);
    }
  }

  isArray(val: any): boolean {
    return Array.isArray(val);
  }

  getAvatarInitial(): string {
    const name = this.profileData?.basicInformation?.fullName || this.userData?.fullName || 'User';
    return name.trim().charAt(0).toUpperCase();
  }

  getStatusBadgeVariant(status?: string): 'success' | 'warning' | 'danger' | 'secondary' {
    if (!status) return 'secondary';
    const s = status.toLowerCase();
    if (s === 'active') return 'success';
    if (s.includes('pending')) return 'warning';
    if (s === 'suspended' || s === 'blocked' || s === 'deactivated') return 'danger';
    return 'secondary';
  }

  getContractBadgeVariant(status?: string): 'primary' | 'success' | 'warning' | 'danger' | 'secondary' {
    if (!status) return 'primary';
    const s = status.toLowerCase();
    if (s === 'active' || s === 'open' || s === 'in progress') return 'primary';
    if (s === 'completed' || s === 'closed') return 'success';
    if (s === 'pending') return 'warning';
    if (s === 'cancelled' || s === 'rejected') return 'danger';
    return 'secondary';
  }

  formatContractType(type?: string): string {
    if (!type) return '';
    return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  }

  getSocialIcon(platform?: string): string {
    if (!platform) return 'bi bi-link-45deg';
    const p = platform.toLowerCase();
    if (p.includes('linkedin')) return 'bi bi-linkedin';
    if (p.includes('github')) return 'bi bi-github';
    if (p.includes('twitter') || p.includes('x')) return 'bi bi-twitter-x';
    if (p.includes('facebook')) return 'bi bi-facebook';
    if (p.includes('instagram')) return 'bi bi-instagram';
    if (p.includes('youtube')) return 'bi bi-youtube';
    if (p.includes('dribbble')) return 'bi bi-dribbble';
    if (p.includes('behance')) return 'bi bi-behance';
    return 'bi bi-globe';
  }

  getSocialColorClass(platform?: string): string {
    if (!platform) return 'bg-primary bg-opacity-10 text-primary';
    const p = platform.toLowerCase();
    if (p.includes('linkedin')) return 'bg-primary bg-opacity-10 text-primary';
    if (p.includes('github')) return 'bg-dark bg-opacity-10 text-dark';
    if (p.includes('twitter') || p.includes('x')) return 'bg-dark bg-opacity-10 text-dark';
    if (p.includes('instagram')) return 'bg-danger bg-opacity-10 text-danger';
    if (p.includes('youtube')) return 'bg-danger bg-opacity-10 text-danger';
    return 'bg-primary bg-opacity-10 text-primary';
  }

  getSocialPlatformName(platform?: string): string {
    if (!platform) return 'Social Profile';
    return platform.charAt(0).toUpperCase() + platform.slice(1);
  }

  viewAllContracts(event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    if (this.role === 'client' || this.viewerRole === 'client') {
      this.router.navigate(['/manage-contract']);
    } else {
      this.router.navigate(['/my-contracts']);
    }
  }

  getPortfolioImageUrl(item: any): string {
    if (!item || !item.media || !item.media.length) {
      return 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80&w=600&h=350';
    }
    const first = item.media[0];
    if (typeof first === 'string') {
      return first;
    }
    if (first && typeof first === 'object' && first.url) {
      return first.url;
    }
    return 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80&w=600&h=350';
  }

  handleImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80&w=600&h=350';
    }
  }

  formatUrl(url?: string): string {
    if (!url || url.trim() === '' || url === '#') return '#';
    const trimmed = url.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    return `https://${trimmed}`;
  }

  openExternalUrl(url?: string): void {
    if (!url) return;
    const formatted = this.formatUrl(url);
    if (formatted !== '#') {
      window.open(formatted, '_blank', 'noopener,noreferrer');
    }
  }

  openPortfolioModal(item: any): void {
    this.selectedPortfolio = item;
    this.selectedMediaIndex = 0;
  }

  closePortfolioModal(): void {
    this.selectedPortfolio = null;
    this.selectedMediaIndex = 0;
  }

  @HostListener('document:keydown.escape')
  onEscapePress(): void {
    if (this.selectedPortfolio) {
      this.closePortfolioModal();
    }
  }

  getActivePortfolioMediaUrl(): string {
    if (!this.selectedPortfolio) return '';
    if (this.selectedPortfolio.media && this.selectedPortfolio.media.length > this.selectedMediaIndex) {
      const m = this.selectedPortfolio.media[this.selectedMediaIndex];
      if (typeof m === 'string') return m;
      if (m && typeof m === 'object' && m.url) return m.url;
    }
    return this.getPortfolioImageUrl(this.selectedPortfolio);
  }
}
