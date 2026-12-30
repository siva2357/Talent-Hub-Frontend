import { Component, OnInit, OnDestroy, AfterViewInit, ViewChild, TemplateRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { TransactionService } from '../../../core/services/transaction.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import { FreelancerFinancialReportData } from '../../../core/models/ai-intelligence.model';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { StatCard } from '../../../library/shared/components/stat-card/stat-card';
import { Badge } from '../../../library/ui/components/badge/badge';
import { Button } from '../../../library/ui/components/button/button';
import { DropdownItem, StatCardData, TableColumn } from '../../../core/models/ui.model';

@Component({
  selector: 'app-finance-overview',
  standalone: true,
  imports: [CommonModule, FormsModule, StatCard, Badge, Button],
  templateUrl: './finance-overview.html',
  styleUrl: './finance-overview.css'
})
export class FinanceOverview implements OnInit, AfterViewInit, OnDestroy {
  stats: any = {
    totalEarned: 0,
    platformFees: 0,
    totalReceived: 0,
    withdrawnAmount: 0,
    pendingWithdrawal: 0,
    availableBalance: 0
  };

  contractEarnings: any[] = [];
  loading: boolean = true;

  // On-demand Freelancer AI Financial Report state
  aiReport: FreelancerFinancialReportData | null = null;
  isLoadingAiReport: boolean = false;
  isRefreshingAi: boolean = false;
  aiReportError: string | null = null;
  private aiReportSub: Subscription | null = null;

  @ViewChild('contractTpl') contractTpl!: TemplateRef<any>;
  @ViewChild('typeTpl') typeTpl!: TemplateRef<any>;
  @ViewChild('statusTpl') statusTpl!: TemplateRef<any>;
  @ViewChild('dateTpl') dateTpl!: TemplateRef<any>;
  @ViewChild('budgetTpl') budgetTpl!: TemplateRef<any>;
  @ViewChild('currencyTpl') currencyTpl!: TemplateRef<any>;
  @ViewChild('earnedTpl') earnedTpl!: TemplateRef<any>;
  @ViewChild('feeTpl') feeTpl!: TemplateRef<any>;
  @ViewChild('receivedTpl') receivedTpl!: TemplateRef<any>;
  @ViewChild('withdrawnTpl') withdrawnTpl!: TemplateRef<any>;
  @ViewChild('actionTpl') actionTpl!: TemplateRef<any>;

  columns: TableColumn[] = [];
  statCardsData: StatCardData[] = [];

  constructor(
    private transactionService: TransactionService,
    private aiIntelligenceService: AiIntelligenceService,
    private toastService: ToastService,
    private http: HttpClient
  ) { }

  ngOnDestroy(): void {
    this.aiReportSub?.unsubscribe();
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.columns = [
        { field: 'title', headerName: 'Contract Title', cellTemplate: this.contractTpl, width: 120 },
        { field: 'type', headerName: 'Contract Type', cellTemplate: this.typeTpl, width: 120 },
        { field: 'budget', headerName: 'Contract Budget', cellTemplate: this.budgetTpl, width: 120 },
        { field: 'status', headerName: 'Contract Status', cellTemplate: this.statusTpl, width: 120 },
        { field: 'lastPaymentDate', headerName: 'End Date', cellTemplate: this.dateTpl, width: 120 },
        { field: 'earned', headerName: 'Earned Amount', cellTemplate: this.earnedTpl, width: 120 },
        { field: 'platformFeesDeducted', headerName: 'Platform Fee', cellTemplate: this.feeTpl, width: 120 },
        { field: 'receivedAmount', headerName: 'Received Amount', cellTemplate: this.receivedTpl, width: 120 },
        { field: 'netWithdrawnAmount', headerName: 'Withdrawn Amount', cellTemplate: this.withdrawnTpl, width: 120 },
        { field: 'actions', headerName: 'Actions', cellTemplate: this.actionTpl, minWidth: 150 }
      ];
    });
  }

  ngOnInit(): void {
    this.loadData();
  }

  // Static AI Finance Score & Motivational Earnings Target Ladder (ready for Gen AI backend)
  get aiEarningsGoal(): {
    netEarned: number;
    rangeStart: number;
    currentTarget: number;
    currentTargetLabel: string;
    currentTierName: string;
    nextTarget: number;
    targetProgressPercent: number;
    remainingToTarget: number;
    financeScore: number;
    scoreTierLabel: string;
    scoreTierClass: string;
    retentionPercent: number;
    recommendedNextContract: number;
    estimatedContractsNeeded: number;
    milestones: { target: number; label: string; tier: string; achieved: boolean; isCurrent: boolean }[];
    motivationSummary: string;
    growthRecommendations: { icon: string; title: string; tip: string }[];
  } {
    const grossEarned = Number(this.stats.totalEarned) || 0;
    const fees = Number(this.stats.platformFees) || 0;
    const netEarned = Math.max(0, Number(this.stats.totalReceived) || 0);

    const tiers = [
      { target: 100000, label: '₹1,00,000', short: '₹1L', tier: 'First Milestone' },
      { target: 250000, label: '₹2,50,000', short: '₹2.5L', tier: 'Rising Pro' },
      { target: 500000, label: '₹5,00,000', short: '₹5L', tier: 'Top Earner' },
      { target: 1000000, label: '₹10,00,000', short: '₹10L', tier: 'Elite Freelancer' }
    ];

    let currentIdx = tiers.findIndex(t => netEarned < t.target);
    if (currentIdx === -1) {
      currentIdx = tiers.length - 1;
    }

    const activeTier = tiers[currentIdx];
    const rangeStart = currentIdx > 0 ? tiers[currentIdx - 1].target : 0;
    const nextTier = tiers[Math.min(currentIdx + 1, tiers.length - 1)];
    const currentTarget = activeTier.target;
    const nextTarget = currentIdx < tiers.length - 1 ? nextTier.target : currentTarget * 2;

    const targetProgressPercent = Math.min(100, Math.round((netEarned / currentTarget) * 100));
    const remainingToTarget = Math.max(0, Math.round(currentTarget - netEarned));

    const retentionPercent = grossEarned > 0 ? Math.round((netEarned / grossEarned) * 100) : 92;

    // Recommend a next contract size (e.g. at least ₹50,000 to close the ₹72,250 gap in 1-2 contracts)
    const rawTargetContract = remainingToTarget > 0
      ? Math.max(40000, Math.min(75000, Math.ceil((remainingToTarget / 1.5) / 5000) * 5000))
      : 50000;
    const recommendedNextContract = Math.max(50000, rawTargetContract);

    const netPerRecommended = Math.round(recommendedNextContract * (retentionPercent / 100));
    const estimatedContractsNeeded = remainingToTarget > 0
      ? Math.max(1, Math.ceil(remainingToTarget / Math.max(10000, netPerRecommended)))
      : 0;

    // Finance Score out of 100% directly aligned with the current earnings target range
    const financeScore = targetProgressPercent;

    let scoreTierLabel = 'Getting Started';
    let scoreTierClass = 'score-starter';
    if (financeScore >= 80) {
      scoreTierLabel = 'Goal Crusher';
      scoreTierClass = 'score-high';
    } else if (financeScore >= 40) {
      scoreTierLabel = 'Building Momentum';
      scoreTierClass = 'score-mid';
    }

    const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
    const recAmt = fmt(recommendedNextContract);
    const motivationSummary = netEarned === 0
      ? `Position your profile for ${recAmt}+ full-scope engagements from day one to reach your ${fmt(currentTarget)} milestone faster with fewer, higher-value clients.`
      : `You've retained ${fmt(netEarned)} net after ${fmt(fees)} in platform fees (${targetProgressPercent}% of ${fmt(currentTarget)}). Moving up to ${recAmt}+ contracts closes the remaining ${fmt(remainingToTarget)} in ~${estimatedContractsNeeded} contract${estimatedContractsNeeded > 1 ? 's' : ''} — here's how to win them:`;

    const growthRecommendations = [
      {
        icon: 'bi-layers-fill',
        title: 'Bundle Full-Scope Deliverables',
        tip: `Propose end-to-end packages (architecture, build, QA & deployment) instead of single tasks so clients see clear value in ${recAmt}+ budgets.`
      },
      {
        icon: 'bi-signpost-split-fill',
        title: 'Pitch Milestone-Based Plans',
        tip: `Break larger projects into 3–4 funded phases with clear timelines to reduce client risk and make ${recAmt}+ commitments easier to approve.`
      },
      {
        icon: 'bi-patch-check-fill',
        title: 'Lead With Proven Outcomes',
        tip: `Showcase verified client feedback, completed portfolio demos, and measurable ROI in proposals to justify ${recAmt}+ contract rates.`
      }
    ];

    const milestones = tiers.map((t, idx) => ({
      target: t.target,
      label: t.label,
      tier: t.tier,
      achieved: netEarned >= t.target,
      isCurrent: idx === currentIdx && netEarned < t.target
    }));

    return {
      netEarned,
      rangeStart,
      currentTarget,
      currentTargetLabel: activeTier.short,
      currentTierName: activeTier.tier,
      nextTarget,
      targetProgressPercent,
      remainingToTarget,
      financeScore,
      scoreTierLabel,
      scoreTierClass,
      retentionPercent,
      recommendedNextContract,
      estimatedContractsNeeded,
      milestones,
      motivationSummary,
      growthRecommendations
    };
  }

  triggerAiInsights(): void {
    this.loadAiFinancialReport(!!this.aiReport);
  }

  refreshAiInsights(): void {
    this.loadAiFinancialReport(true);
  }

  loadAiFinancialReport(isRefresh: boolean = false): void {
    this.aiReportSub?.unsubscribe();
    this.aiReportError = null;

    if (isRefresh) {
      this.isRefreshingAi = true;
    } else {
      this.isLoadingAiReport = true;
    }

    this.aiReportSub = this.aiIntelligenceService
      .getFreelancerFinancialReport()
      .subscribe({
        next: (response) => {
          this.isLoadingAiReport = false;
          this.isRefreshingAi = false;
          if (response?.success && response?.data) {
            this.aiReport = response.data;
            this.toastService.show(
              response.message || 'Freelancer AI earnings report generated.',
              'success'
            );
          }
        },
        error: (err) => {
          this.isLoadingAiReport = false;
          this.isRefreshingAi = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiReportError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  getScoreTierClass(progressPercent: number): string {
    if (progressPercent >= 80) return 'score-high';
    if (progressPercent >= 40) return 'score-mid';
    return 'score-starter';
  }

  getActionCardIconClass(icon?: string): string {
    const raw = (icon || '').trim().toLowerCase();
    if (raw.startsWith('bi-')) return raw;

    const iconMap: Record<string, string> = {
      trend: 'bi-graph-up-arrow',
      trending: 'bi-graph-up-arrow',
      growth: 'bi-graph-up-arrow',
      flag: 'bi-flag-fill',
      milestone: 'bi-flag-fill',
      layers: 'bi-layers-fill',
      stack: 'bi-layers-fill',
      clock: 'bi-clock-history',
      shield: 'bi-shield-check',
      check: 'bi-patch-check-fill',
      trophy: 'bi-trophy-fill',
      wallet: 'bi-wallet2',
      lightbulb: 'bi-lightbulb-fill',
      stars: 'bi-stars'
    };

    return iconMap[raw] || 'bi-stars';
  }

  isMilestoneCompleted(status: string): boolean {
    const s = (status || '').toLowerCase();
    return s === 'completed' || s === 'achieved' || s === 'done';
  }

  isMilestoneActive(status: string): boolean {
    const s = (status || '').toLowerCase();
    return s === 'active' || s === 'current' || s === 'in_progress';
  }

  loadData(): void {
    this.loading = true;

    // Load Stats and Contract Earnings from the Report
    this.transactionService.getFreelancerFinanceReport().subscribe({
      next: (res: any) => {
        if (res.success && res.report && Array.isArray(res.report)) {
          this.contractEarnings = res.report;

          let tEarned = 0;
          let tReceived = 0;
          let tWithdrawn = 0;
          let tPlatformFees = 0;
          let tPendingWithdrawal = 0;

          res.report.forEach((contract: any) => {
            tEarned += (contract.earned !== undefined ? contract.earned : (contract.budget || 0));
            tWithdrawn += (contract.netWithdrawnAmount || 0);
            tPlatformFees += (contract.platformFeesDeducted || 0);
            tPendingWithdrawal += (contract.pendingWithdrawnAmount || 0);
          });

          tReceived = tEarned - tPlatformFees;

          this.stats = {
            totalEarned: tEarned,
            platformFees: tPlatformFees,
            totalReceived: tReceived,
            withdrawnAmount: tWithdrawn,
            pendingWithdrawal: tPendingWithdrawal,
            availableBalance: Math.max(0, Math.round((tReceived - tWithdrawn - tPendingWithdrawal) * 100) / 100)
          };

          const formatCurrency = (val: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);

          this.statCardsData = [
            { title: 'TOTAL RECEIVED', value: formatCurrency(tReceived), icon: 'bi bi-box-arrow-in-down' },
            { title: 'WITHDRAWN AMOUNT', value: formatCurrency(tWithdrawn), icon: 'bi bi-bank' },
            { title: 'PENDING WITHDRAWAL', value: formatCurrency(tPendingWithdrawal), icon: 'bi bi-clock-history' },
            { title: 'TOTAL BALANCE', value: formatCurrency(this.stats.availableBalance), icon: 'bi bi-bar-chart' }
          ];
        }
        this.loading = false;
      },
      error: (err) => {
        console.error('Error loading finance report:', err);
        this.loading = false;
      }
    });
  }

  isWithdrawing: boolean = false;
  selectedContractForWithdrawal: any = null;
  withdrawalAmount: number = 0;
  platformFee: number = 0;
  netAmount: number = 0;

  withdrawForm = {
    bankName: '',
    accountNumber: '',
    ifscCode: ''
  };

  withdraw(contract: any): void {
    if (!contract || (!contract.contractId && !contract._id)) return;

    const available = (contract.balance !== undefined && contract.balance !== null)
      ? contract.balance
      : ((contract.receivedAmount || 0) - (contract.grossWithdrawnAmount || contract.withdrawnAmount || 0));
    if (available <= 0) {
      alert('No funds available to withdraw for this contract.');
      return;
    }

    this.withdrawalAmount = available;
    this.platformFee = available * 0.075; // 7.5% Platform Fee
    this.netAmount = this.withdrawalAmount - this.platformFee;

    this.selectedContractForWithdrawal = contract;
    this.withdrawForm = { bankName: '', accountNumber: '', ifscCode: '' };
  }

  closeWithdrawModal(): void {
    this.selectedContractForWithdrawal = null;
  }

  submitWithdrawRequest(): void {
    if (!this.selectedContractForWithdrawal) return;

    this.isWithdrawing = true;
    const payload = {
      contractId: this.selectedContractForWithdrawal.contractId || this.selectedContractForWithdrawal._id,
      amount: this.withdrawalAmount,
      netAmount: this.netAmount,
      bankDetails: this.withdrawForm
    };

    this.transactionService.withdrawFunds(payload).subscribe({
      next: (res: any) => {
        if (res.success) {
          alert('Withdrawal request submitted successfully! Admin will review and process the transfer.');
          this.closeWithdrawModal();
          this.loadData(); // Reload stats
        } else {
          alert('Withdrawal failed: ' + (res.message || 'Unknown error'));
        }
        this.isWithdrawing = false;
      },
      error: (err) => {
        console.error('Withdraw error', err);
        alert('An error occurred while submitting the withdrawal request.');
        this.isWithdrawing = false;
      }
    });
  }

  getInitials(title: string): string {
    if (!title) return 'C';
    return title.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
  }

  downloadInvoice(contractId: string): void {
    if (!contractId) return;
    const token = localStorage.getItem('token');

    const apiUrl = `${environment.apiGatewayUrl}/finance/payments/${contractId}/download`;

    this.http.get(apiUrl, {
      headers: { 'Authorization': `Bearer ${token}` },
      responseType: 'blob'
    }).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Invoice_${contractId}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
      },
      error: (err) => {
        console.error('Failed to download invoice:', err);
        alert('Failed to download invoice. Please try again.');
      }
    });
  }

  getDropdownItems(row: any): DropdownItem[] {
    const items: DropdownItem[] = [];

    if (row.status?.toLowerCase() === 'completed') {
      const pending = row.grossPendingWithdrawnAmount || row.pendingWithdrawnAmount || 0;
      const received = row.receivedAmount || 0;
      const grossWithdrawn = row.grossWithdrawnAmount || row.withdrawnAmount || 0;
      const available = (row.balance !== undefined && row.balance !== null) ? row.balance : (received - grossWithdrawn);

      let hasWithdrawnSuccessfully = false;

      if (pending > 0) {
        items.push({ label: 'Pending Withdrawal', value: 'pending', icon: 'bi-hourglass-split', disabled: true, className: 'text-warning' });
      } else if (available > 0) {
        items.push({ label: 'Withdraw', value: 'withdraw', icon: 'bi-cash-coin', className: 'text-success' });
      } else {
        items.push({ label: 'Withdrawn Successfully', value: 'withdrawn', icon: 'bi-check2-circle', disabled: true, className: 'text-success' });
        hasWithdrawnSuccessfully = true;
      }

      if (hasWithdrawnSuccessfully) {
        items.push({ label: 'Invoice', value: 'invoice', icon: 'bi-download', className: 'text-muted' });
      }
    }

    if (items.length === 0) {
      items.push({ label: 'No actions', value: 'none', disabled: true, className: 'text-muted small' });
    }

    return items;
  }

  handleAction(event: DropdownItem, row: any) {
    if (event.value === 'withdraw') {
      this.withdraw(row);
    } else if (event.value === 'invoice') {
      this.downloadInvoice(row.contractId || row._id);
    }
  }
}
