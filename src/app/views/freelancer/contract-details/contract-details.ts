import { Component, OnInit } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { ContractService } from '../../../core/services/contract.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import { Contract } from '../../../core/models/contract.model';
import { CommonModule } from '@angular/common';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { StatCard } from '../../../library/shared/components/stat-card/stat-card';
import { StatCardData } from '../../../core/models/ui.model';

@Component({
  selector: 'app-contract-details',
  imports: [RouterLink, CommonModule, Button, Badge, StatCard],
  templateUrl: './contract-details.html',
  styleUrl: './contract-details.css'
})
export class ContractDetails implements OnInit {
  contractId: string | null = null;
  contract: Contract | null = null;
  isLoading = true;
  isApplying = false;
  isApplied = false; 
  isSaved = false;
  isSaving = false;
  isAnalyzingRisk = false;

  constructor(
    private route: ActivatedRoute,
    private contractService: ContractService,
    private toastService: ToastService
  ) { }

  get projectStats(): StatCardData[] {
    if (!this.contract) return [];

    const formatDate = (d: string | Date | undefined) => {
      if (!d) return 'Not Set';
      return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    return [
      { title: 'Contract Type', value: this.contract.contractType || 'N/A', icon: 'bi-file-earmark-text' },
      { title: 'Estimated Budget', value: `${this.contract.currency || '₹'} ${this.contract.estimatedBudget || 0}`, icon: 'bi-wallet2' },
      { title: 'Category', value: this.contract.contractCategory || 'General', icon: 'bi-folder' },
      { title: 'Start Date', value: formatDate(this.contract.contractStartDate), icon: 'bi-calendar-event' },
      { title: 'End Date', value: formatDate(this.contract.contractEndDate), icon: 'bi-calendar-x' },
      { title: 'Total Duration', value: this.contract.totalDuration || 'Not Specified', icon: 'bi-clock-history' }
    ];
  }

  // Static AI Contract Risk & Summary preview (ready to wire to Gen AI risk analysis endpoint)
  get aiRiskAnalysis(): {
    riskScore: number;
    level: string;
    verdict: string;
    summary: string;
    advice: string;
    icon: string;
    badgeClass: string;
    barClass: string;
    scoreTextClass: string;
    factors: { title: string; status: string; detail: string; icon: string; badgeClass: string }[];
  } {
    const c = this.contract;
    const budget = Number(c?.estimatedBudget) || 0;
    const descLen = (c?.contractDescription || '').replace(/<[^>]*>/g, '').trim().length;

    let durationDays = 0;
    if (c?.contractStartDate && c?.contractEndDate) {
      const diff = new Date(c.contractEndDate).getTime() - new Date(c.contractStartDate).getTime();
      durationDays = Math.max(1, Math.ceil(diff / (1000 * 3600 * 24)));
    }

    // Factor 1: Timeline & Delay Risk
    const isTightTimeline = durationDays > 0 && durationDays < 14;
    const isLongTimeline = durationDays > 75;
    const timelineRisk = isTightTimeline ? 28 : isLongTimeline ? 14 : 8;
    const timelineStatus = isTightTimeline ? 'High' : isLongTimeline ? 'Medium' : 'Low';
    const timelineDetail = durationDays === 0
      ? 'Start/end dates not fully specified—clarify milestone deadlines before accepting.'
      : isTightTimeline
        ? `Tight ${durationDays}-day window increases delivery delay risk; confirm priority scope early.`
        : `Balanced ${durationDays}-day schedule provides healthy buffer for phased delivery.`;

    // Factor 2: Scope Clarity Risk
    const isVagueScope = descLen < 90;
    const scopeRisk = isVagueScope ? 26 : descLen < 200 ? 14 : 6;
    const scopeStatus = isVagueScope ? 'Medium' : 'Low';
    const scopeDetail = isVagueScope
      ? 'Description is brief—clarify exact deliverables and acceptance criteria to prevent scope creep.'
      : 'Contract description provides clear objectives and delivery context for planning phases.';

    // Factor 3: Budget Adequacy
    const dailyRate = durationDays > 0 ? budget / durationDays : budget / 30;
    const isLowBudget = budget > 0 && dailyRate < 700;
    const budgetRisk = isLowBudget ? 22 : 7;
    const budgetStatus = isLowBudget ? 'Medium' : 'Low';
    const budgetDetail = budget > 0
      ? (isLowBudget
        ? `₹${budget.toLocaleString('en-IN')} across ${durationDays || 30} days may feel tight—align scope to budget.`
        : `₹${budget.toLocaleString('en-IN')} estimated budget aligns well with the expected contract timeline.`)
      : 'Budget not yet finalized—confirm milestone amounts in the legal contract.';

    // Factor 4: Client & Payment Reliability
    const hasClientProfile = !!(c?.clientName && c?.clientEmail);
    const clientRisk = hasClientProfile ? 6 : 16;
    const clientStatus = hasClientProfile ? 'Low' : 'Medium';
    const clientDetail = hasClientProfile
      ? 'Verified client profile with TalentHub milestone escrow protection before work starts.'
      : 'Limited client metadata visible—ensure escrow is funded prior to starting Phase 1.';

    const riskScore = Math.max(12, Math.min(88, timelineRisk + scopeRisk + budgetRisk + clientRisk));

    const badgeFor = (status: string) =>
      status === 'High' ? 'factor-high' : status === 'Medium' ? 'factor-medium' : 'factor-low';

    const factors = [
      {
        title: 'Timeline & Delay Risk',
        status: `${timelineStatus} Risk`,
        detail: timelineDetail,
        icon: 'bi-clock-history text-primary',
        badgeClass: badgeFor(timelineStatus)
      },
      {
        title: 'Scope Clarity',
        status: `${scopeStatus} Risk`,
        detail: scopeDetail,
        icon: 'bi-file-earmark-check text-info',
        badgeClass: badgeFor(scopeStatus)
      },
      {
        title: 'Budget Alignment',
        status: `${budgetStatus} Risk`,
        detail: budgetDetail,
        icon: 'bi-wallet2 text-success',
        badgeClass: badgeFor(budgetStatus)
      },
      {
        title: 'Client & Payment Safety',
        status: `${clientStatus} Risk`,
        detail: clientDetail,
        icon: 'bi-shield-check ai-accent-text',
        badgeClass: badgeFor(clientStatus)
      }
    ];

    if (riskScore <= 35) {
      return {
        riskScore,
        level: 'Low Risk',
        verdict: 'Safe to Apply',
        summary: `This contract scores ${riskScore}% on the AI Risk Index. Timeline, budget, and scope clarity indicate low likelihood of unexpected delays or payment friction.`,
        advice: 'Proceed with a tailored proposal outlining 2–3 structured milestone phases to lock in smooth approvals.',
        icon: 'bi-shield-fill-check',
        badgeClass: 'risk-low',
        barClass: 'bg-success',
        scoreTextClass: 'text-success',
        factors
      };
    }

    if (riskScore <= 60) {
      return {
        riskScore,
        level: 'Moderate Risk',
        verdict: 'Clarify Scope & Dates',
        summary: `This contract scores ${riskScore}% on the AI Risk Index. There are moderate risk signals around timeline tightness or scope specificity that should be clarified upfront.`,
        advice: 'Ask the client to confirm exact phase deliverables and acceptance checks during the interview before signing.',
        icon: 'bi-shield-fill-exclamation',
        badgeClass: 'risk-medium',
        barClass: 'bg-warning',
        scoreTextClass: 'text-warning',
        factors
      };
    }

    return {
      riskScore,
      level: 'High Risk',
      verdict: 'Review Carefully',
      summary: `This contract scores ${riskScore}% on the AI Risk Index due to tight deadlines, brief scope details, or budget-to-duration pressure that could lead to delays or rework.`,
      advice: 'Negotiate realistic milestone deadlines and confirm full escrow funding before starting any deliverables.',
      icon: 'bi-shield-fill-x',
      badgeClass: 'risk-high',
      barClass: 'bg-danger',
      scoreTextClass: 'text-danger',
      factors
    };
  }

  reEvaluateRisk(): void {
    this.isAnalyzingRisk = true;
    // Static UI preview — ready to replace with Gen AI contract risk endpoint
    setTimeout(() => {
      this.isAnalyzingRisk = false;
    }, 550);
  }

  ngOnInit(): void {
    this.contractId = this.route.snapshot.paramMap.get('id');
    if (this.contractId) {
      this.fetchContractDetails();
    } else {
      this.isLoading = false;
    }
  }

  fetchContractDetails(): void {
    this.isLoading = true;
    this.contractService.getContractById(this.contractId!).subscribe({
      next: (res) => {
        if (res.success) {
          this.contract = res.data || (res as any).contract; 
          if (this.contract && (this.contract as any).hasApplied !== undefined) {
            this.isApplied = (this.contract as any).hasApplied;
          }
          if (this.contract && (this.contract as any).hasSaved !== undefined) {
            this.isSaved = (this.contract as any).hasSaved;
          }
        }
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Failed to fetch contract details', err);
        this.isLoading = false;
      }
    });
  }

  applyForContract(): void {
    if (!this.contractId) return;
    this.isApplying = true;

    this.contractService.applyForContract(this.contractId).subscribe({
      next: (res) => {
        setTimeout(() => {
          if (res.success) {
            this.isApplied = true;
            this.toastService.show('Successfully applied to the contract!', 'success');
          }
          this.isApplying = false;
        }, 500);
      },
      error: (err) => {
        setTimeout(() => {
          console.error('Failed to apply', err);
          this.toastService.show(err.error?.message || 'Failed to apply. You might have already applied.', 'error');
          this.isApplying = false;
        }, 500);
      }
    });
  }

  withdrawApplication(): void {
    if (!this.contractId) return;
    this.isApplying = true;

    this.contractService.withdrawFromContract(this.contractId).subscribe({
      next: (res) => {
        setTimeout(() => {
          if (res.success) {
            this.isApplied = false;
            this.toastService.show('Successfully withdrawn application.', 'info');
          }
          this.isApplying = false;
        }, 500);
      },
      error: (err) => {
        setTimeout(() => {
          console.error('Failed to withdraw', err);
          this.toastService.show(err.error?.message || 'Failed to withdraw application.', 'error');
          this.isApplying = false;
        }, 500);
      }
    });
  }

  toggleSave(): void {
    if (!this.contractId || this.isSaving) return;
    this.isSaving = true;

    if (this.isSaved) {
      this.contractService.unsaveContract(this.contractId).subscribe({
        next: (res) => {
          if (res.success) {
            this.isSaved = false;
          }
          this.isSaving = false;
        },
        error: (err) => {
          console.error('Failed to unsave', err);
          this.isSaving = false;
        }
      });
    } else {
      this.contractService.saveContract(this.contractId).subscribe({
        next: (res) => {
          if (res.success) {
            this.isSaved = true;
          }
          this.isSaving = false;
        },
        error: (err) => {
          console.error('Failed to save', err);
          this.isSaving = false;
        }
      });
    }
  }
}
