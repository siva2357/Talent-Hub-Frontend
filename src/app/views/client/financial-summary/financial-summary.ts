import { Component, OnInit, OnDestroy, TemplateRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { TransactionService } from '../../../core/services/transaction.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import { FinancialAdvisorResponseData } from '../../../core/models/ai-intelligence.model';
import { Router } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { StatCard, StatCardData } from '../../../library/shared/components/stat-card/stat-card';
import { Table, TableColumn } from '../../../library/ui/components/table/table';
import { Badge } from '../../../library/ui/components/badge/badge';
import { Button } from '../../../library/ui/components/button/button';
import { Dropdown, DropdownItem } from '../../../library/ui/components/dropdown/dropdown';

Chart.register(...registerables);

@Component({
  selector: 'app-financial-summary',
  standalone: true,
  imports: [CommonModule, StatCard, Table, Badge, Button, Dropdown],
  templateUrl: './financial-summary.html',
  styleUrl: './financial-summary.css'
})
export class FinancialSummary implements OnInit, AfterViewInit, OnDestroy {
  stats: any = {
    totalSpent: 0,
    escrowBalance: 0,
    platformFees: 0,
    pendingPayments: 0,
    completedContracts: 0
  };
  contracts: any[] = [];
  invoices: any[] = [];
  loading: boolean = true;

  // Live AI Financial Advisor state
  aiAdvice: FinancialAdvisorResponseData | null = null;
  isLoadingAiAdvice: boolean = false;
  isRefreshingAiSummary: boolean = false;
  aiAdviceError: string | null = null;
  private aiAdviceSub: Subscription | null = null;

  statCards: StatCardData[] = [];
  columns: TableColumn[] = [];

  @ViewChild('invoiceIdTpl') invoiceIdTpl!: TemplateRef<any>;
  @ViewChild('contractTpl') contractTpl!: TemplateRef<any>;
  @ViewChild('amountTpl') amountTpl!: TemplateRef<any>;
  @ViewChild('feeTpl') feeTpl!: TemplateRef<any>;
  @ViewChild('statusTpl') statusTpl!: TemplateRef<any>;
  @ViewChild('actionTpl') actionTpl!: TemplateRef<any>;

  distributionChart: any[] = [];
  chartInstance: any = null;

  constructor(
    private transactionService: TransactionService,
    private aiIntelligenceService: AiIntelligenceService,
    private toastService: ToastService,
    private router: Router
  ) { }

  ngOnDestroy(): void {
    this.aiAdviceSub?.unsubscribe();
  }

  get totalDistributionAmount(): number {
    return (Number(this.stats.totalSpent) || 0) +
           (Number(this.stats.escrowBalance) || 0) +
           (Number(this.stats.platformFees) || 0) +
           (Number(this.stats.pendingPayments) || 0);
  }

  get aiFinanceInsights(): {
    contractCount: number;
    totalOutflow: number;
    avgContractBudget: number;
    suggestedNextInvest: number;
    escrowAvailable: number;
    pendingToFund: number;
    feeRatePercent: number;
    recommendations: { icon: string; title: string; text: string }[];
    spendingTip: string;
  } {
    const totalSpent = Number(this.stats.totalSpent) || 0;
    const escrowAvailable = Number(this.stats.escrowBalance) || 0;
    const platformFees = Number(this.stats.platformFees) || 0;
    const pendingToFund = Number(this.stats.pendingPayments) || 0;

    const totalOutflow = totalSpent + platformFees;
    const contractCount = Math.max(this.invoices.length, totalSpent > 0 ? 1 : 0);
    const feeRatePercent = totalSpent > 0 ? Math.round((platformFees / totalSpent) * 1000) / 10 : 10;
    const avgContractBudget = contractCount > 0 ? totalSpent / contractCount : 0;
    const suggestedNextInvest = avgContractBudget > 0
      ? Math.round((avgContractBudget + Math.max(10000, avgContractBudget * 0.33)) / 5000) * 5000
      : 0;

    const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
    const fmtExact = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const recommendations = [
      {
        icon: 'bi-shield-check text-success',
        title: 'Feedback-Driven Trust & Scaling',
        text: avgContractBudget > 0
          ? `If you are highly satisfied with your freelancer's submitted feedback on this ${fmt(avgContractBudget)} contract, you can confidently invest at least ${fmt(suggestedNextInvest)} on your next contract.`
          : 'Once you complete a contract and submit freelancer feedback, AI will recommend how much you can safely invest in future projects.'
      },
      {
        icon: 'bi-diagram-3-fill text-primary',
        title: 'Structure Future Contracts',
        text: `Split higher-value projects into 3 milestone phases (30% Setup, 40% Core Delivery, 30% QA) and include a ${feeRatePercent}% platform fee buffer.`
      }
    ];

    let spendingTip = 'Complete and review your first contract to unlock feedback-based AI investment recommendations.';
    if (pendingToFund > 0) {
      spendingTip = `Fund your ${fmtExact(pendingToFund)} pending commitment first. For high-trust freelancers (based on your feedback), you can scale next contracts up to ${fmt(suggestedNextInvest)}+.`;
    } else if (avgContractBudget > 0) {
      spendingTip = `With ₹0.00 pending dues and a ${fmt(avgContractBudget)} current contract benchmark, strong freelancer feedback supports investing at least ${fmt(suggestedNextInvest)} in your next contract.`;
    }

    return {
      contractCount,
      totalOutflow,
      avgContractBudget,
      suggestedNextInvest,
      escrowAvailable,
      pendingToFund,
      feeRatePercent,
      recommendations,
      spendingTip
    };
  }

  get aiFinancialSummary(): string {
    const totalSpent = Number(this.stats.totalSpent) || 0;
    const fees = Number(this.stats.platformFees) || 0;
    const insights = this.aiFinanceInsights;

    if (this.totalDistributionAmount === 0) {
      return 'No historical contract spend yet. Once you fund a contract and submit freelancer feedback, AI will show how much you can confidently invest in future contracts.';
    }

    const fmtExact = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
    return `You have spent ${fmtExact(totalSpent)} across ${insights.contractCount} contract(s) (+ ${fmtExact(fees)} platform fees). Based on your freelancer satisfaction & feedback, AI suggests you can confidently invest at least ${fmt(insights.suggestedNextInvest)} in your next contract.`;
  }

  triggerAiFinancialAdvice(): void {
    this.loadAiFinancialAdvice(!!this.aiAdvice);
  }

  refreshAiFinancialSummary(): void {
    this.loadAiFinancialAdvice(true);
  }

  loadAiFinancialAdvice(isRefresh: boolean = false): void {
    this.aiAdviceSub?.unsubscribe();
    this.aiAdviceError = null;

    if (isRefresh) {
      this.isRefreshingAiSummary = true;
    } else {
      this.isLoadingAiAdvice = true;
    }

    this.aiAdviceSub = this.aiIntelligenceService
      .getClientFinancialAdvice('client', 'INR')
      .subscribe({
        next: (response) => {
          this.isLoadingAiAdvice = false;
          this.isRefreshingAiSummary = false;
          if (response?.success && response?.data) {
            this.aiAdvice = response.data;
            this.toastService.show(
              response.message || 'AI Financial Advisor generated.',
              'success'
            );
          }
        },
        error: (err) => {
          this.isLoadingAiAdvice = false;
          this.isRefreshingAiSummary = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiAdviceError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  getInsightIconClass(icon?: string, severity?: string): string {
    const colorMap: Record<string, string> = {
      positive: 'text-success',
      warning: 'text-warning',
      negative: 'text-danger',
      info: 'text-primary',
      neutral: 'text-secondary'
    };
    const colorClass = colorMap[(severity || '').toLowerCase()] || 'text-primary';

    const rawIcon = (icon || '').trim().toLowerCase();
    if (rawIcon.startsWith('bi-')) {
      return `${rawIcon} ${colorClass}`;
    }

    const iconMap: Record<string, string> = {
      shield: 'bi-shield-check',
      'shield-check': 'bi-shield-check',
      diagram: 'bi-diagram-3-fill',
      milestone: 'bi-diagram-3-fill',
      warning: 'bi-exclamation-triangle-fill',
      alert: 'bi-exclamation-circle-fill',
      chart: 'bi-graph-up-arrow',
      trending: 'bi-graph-up-arrow',
      growth: 'bi-graph-up-arrow',
      wallet: 'bi-wallet2',
      money: 'bi-cash-stack',
      clock: 'bi-clock-history',
      calendar: 'bi-calendar-check',
      check: 'bi-check-circle-fill',
      lightbulb: 'bi-lightbulb-fill',
      tip: 'bi-lightbulb-fill',
      stars: 'bi-stars',
      sparkles: 'bi-stars'
    };

    const resolvedIcon = iconMap[rawIcon] || 'bi-stars';
    return `${resolvedIcon} ${colorClass}`;
  }

  ngOnInit(): void {
    this.updateStatCards();
    this.initDefaultDistribution();
    this.loadData();
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.columns = [
        { field: '_id', headerName: 'Invoice ID', cellTemplate: this.invoiceIdTpl },
        { field: 'contractTitle', headerName: 'Contract', cellTemplate: this.contractTpl },
        { field: 'amount', headerName: 'Amount', cellTemplate: this.amountTpl },
        { field: 'platformFee', headerName: 'Platform Fee', cellTemplate: this.feeTpl },
        { field: 'status', headerName: 'Status', cellTemplate: this.statusTpl },
        { field: 'action', headerName: 'Action', cellTemplate: this.actionTpl }
      ];
      this.generateDistributionChart();
    });
  }

  initDefaultDistribution(): void {
    const labels = ['Total Spent', 'Escrow Balance', 'Platform Fees', 'Pending Fund'];
    const colors = ['#198754', '#ffc107', '#0d6efd', '#dc3545'];
    this.distributionChart = labels.map((label, i) => ({
      label,
      amount: 0,
      color: colors[i]
    }));
  }

  updateStatCards(): void {
    const totalSpent = Number(this.stats.totalSpent) || 0;
    const escrowBalance = Number(this.stats.escrowBalance) || 0;
    const platformFees = Number(this.stats.platformFees) || 0;
    const pendingPayments = Number(this.stats.pendingPayments) || 0;

    this.statCards = [
      {
        title: 'TOTAL SPENT',
        value: `₹${totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        icon: 'bi-graph-up-arrow'
      },
      {
        title: 'ESCROW BALANCE',
        value: `₹${escrowBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        icon: 'bi-shield-check'
      },
      {
        title: 'PLATFORM FEES',
        value: `₹${platformFees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        icon: 'bi-percent'
      },
      {
        title: 'UNFUNDED CONTRACTS',
        value: `₹${pendingPayments.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        icon: 'bi-credit-card'
      }
    ];
  }

  loadData(): void {
    this.loading = true;

    this.transactionService.getFinanceStats().subscribe({
      next: (res: any) => {
        if (res && res.success && res.stats) {
          this.stats.totalSpent = Number(res.stats.totalSpent) || 0;
          this.stats.escrowBalance = Number(res.stats.escrowBalance ?? res.stats.upcomingPayments) || 0;
          this.stats.platformFees = Number(res.stats.platformFeesPaid) || 0;
          this.stats.pendingPayments = Number(res.stats.pendingPayments) || 0;
        } else {
          this.stats.totalSpent = 0;
          this.stats.escrowBalance = 0;
          this.stats.platformFees = 0;
          this.stats.pendingPayments = 0;
        }
        this.updateStatCards();
        this.generateDistributionChart();
      },
      error: (err: any) => {
        console.error("Error fetching stats", err);
        this.stats.escrowBalance = 0;
        this.updateStatCards();
        this.generateDistributionChart();
      }
    });

    this.transactionService.getInvoices().subscribe({
      next: (res: any) => {
        if (res.success) {
          this.invoices = (res.invoices || []).filter((inv: any) => inv.type === 'Escrow Funded' || inv.type === 'Deposit');
        }
        this.loading = false;
      },
      error: (err: any) => {
        console.error("Error fetching invoices", err);
        this.loading = false;
      }
    });
  }

  generateDistributionChart(): void {
    const spentAmount = Number(this.stats.totalSpent) || 0;
    const escrowAmount = Number(this.stats.escrowBalance) || 0;
    const feesAmount = Number(this.stats.platformFees) || 0;
    const pendingAmount = Number(this.stats.pendingPayments) || 0;

    const rawData = [spentAmount, escrowAmount, feesAmount, pendingAmount];
    const labels = ['Total Spent', 'Escrow Balance', 'Platform Fees', 'Pending Fund'];
    const colors = ['#198754', '#ffc107', '#0d6efd', '#dc3545'];

    this.distributionChart = labels.map((label, i) => ({
      label,
      amount: rawData[i],
      color: colors[i]
    }));

    const totalSum = rawData.reduce((acc, val) => acc + val, 0);
    const isAllZero = totalSum === 0;

    // If there is no data (all zeros), provide equal slices so doughnut ring is visually rendered
    // with its 4 respective categories and values
    const chartData = isAllZero ? [1, 1, 1, 1] : rawData;

    setTimeout(() => {
      const ctx = document.getElementById('financialChart') as HTMLCanvasElement;
      if (!ctx) return;

      if (this.chartInstance) {
        this.chartInstance.data.labels = labels;
        this.chartInstance.data.datasets[0].data = chartData;
        this.chartInstance.data.datasets[0].backgroundColor = colors;
        this.chartInstance.update();
      } else {
        this.chartInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: labels,
            datasets: [{
              data: chartData,
              backgroundColor: colors,
              borderWidth: 2,
              borderColor: '#ffffff',
              hoverOffset: 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '68%',
            plugins: {
              legend: {
                display: false
              },
              tooltip: {
                callbacks: {
                  label: (context: any) => {
                    const label = context.label || '';
                    const actualAmount = isAllZero ? 0 : (rawData[context.dataIndex] ?? 0);
                    return `${label}: ₹${Number(actualAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                  }
                }
              }
            }
          }
        });
      }
    }, 0);
  }

  getShortId(id: string): string {
    if (!id) return '';
    return String(id).substring(0, 8).toUpperCase();
  }

  getInvoiceDropdownItems(row: any): DropdownItem[] {
    return [
      { label: 'View Transactions', value: 'view-transactions', icon: 'bi bi-eye' },
      { label: 'Download Invoice', value: 'download-invoice', icon: 'bi bi-download' }
    ];
  }

  onInvoiceDropdownAction(item: DropdownItem, row: any): void {
    if (item.value === 'view-transactions') {
      const contractId = row.contractId?._id || row.contractId;
      this.router.navigate(['/transaction-history'], { queryParams: { contractId } });
    } else if (item.value === 'download-invoice') {
      this.downloadInvoice(row._id);
    }
  }

  downloadInvoice(invoiceId: string): void {
    this.transactionService.downloadInvoicePdf(invoiceId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Invoice_${invoiceId}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err: any) => console.error("Error downloading invoice", err)
    });
  }
}
