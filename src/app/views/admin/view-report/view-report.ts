import { Component, OnDestroy, OnInit, ViewChild, ElementRef, TemplateRef } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AdminService } from '../../../core/services/admin.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import {
  ReportAnalyzerPeriod,
  ReportAnalyzerResponseData
} from '../../../core/models/ai-intelligence.model';
import { Chart, registerables } from 'chart.js';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { Table, TableColumn } from '../../../library/ui/components/table/table';
import { InputField, InputOption } from '../../../library/ui/components/input-field/input-field';
import { Pagination } from '../../../library/ui/components/pagination/pagination';

Chart.register(...registerables);

@Component({
  selector: 'app-view-report',
  standalone: true,
  imports: [RouterLink, CommonModule, FormsModule, Button, Badge, Table, InputField, Pagination],
  providers: [DatePipe],
  templateUrl: './view-report.html',
  styleUrl: './view-report.css'
})
export class ViewReport implements OnInit, OnDestroy {
  @ViewChild('chartCanvas') chartCanvas!: ElementRef;
  @ViewChild('cellTemplate', { static: true }) cellTemplate!: TemplateRef<any>;
  chart: any;

  reportId: string | null = null;
  report: any = null;
  data: any = null;
  isLoading = true;
  isDownloading = false;

  // Live AI Report Analyzer state (strictly on-demand via button click)
  aiReportAnalysis: ReportAnalyzerResponseData | null = null;
  isAnalyzingReport = false;
  aiAnalysisError: string | null = null;
  customTargetValue: string = '';
  private aiAnalysisSub: Subscription | null = null;

  periodControl = 'yearly';
  periodOptions: InputOption[] = [
    { label: 'Current Financial Year', value: 'yearly' },
    { label: 'First Half (H1)', value: 'h1' },
    { label: 'Second Half (H2)', value: 'h2' },
    { label: 'Quarter 1 (Q1)', value: 'q1' },
    { label: 'Quarter 2 (Q2)', value: 'q2' },
    { label: 'Quarter 3 (Q3)', value: 'q3' },
    { label: 'Quarter 4 (Q4)', value: 'q4' }
  ];

  tableColumns: TableColumn[] = [];

  currentPage = 1;
  pageSize = 10;

  get paginatedData() {
    if (!this.data || !this.data.tableData) return [];
    const startIndex = (this.currentPage - 1) * this.pageSize;
    return this.data.tableData.slice(startIndex, startIndex + this.pageSize);
  }

  get selectedPeriodLabel(): string {
    return this.periodOptions.find(o => o.value === this.periodControl)?.label || 'Selected Period';
  }

  get reportCategoryKey(): 'Users' | 'Contracts' | 'Financial' {
    const cat = (this.report?.category || '').toLowerCase();
    if (cat === 'users') return 'Users';
    if (cat === 'contracts') return 'Contracts';
    return 'Financial';
  }

  get aiCardPromptMeta(): { badge: string; title: string; subtitle: string; description: string; targetPlaceholder: string } {
    if (this.reportCategoryKey === 'Users') {
      return {
        badge: 'User Growth AI',
        title: 'AI Report Analyzer',
        subtitle: 'User acquisition insights & target attainment plan',
        description: 'Analyze client vs. freelancer signups, active growth trends, and get an AI action plan to reach your next user milestone.',
        targetPlaceholder: 'Optional target (e.g. 50 users)'
      };
    }
    if (this.reportCategoryKey === 'Contracts') {
      return {
        badge: 'Contract Analytics AI',
        title: 'AI Report Analyzer',
        subtitle: 'Fill rate insights & target attainment plan',
        description: 'Evaluate contract completion velocity, talent matching coverage, and get an AI action plan to hit your fill-rate target.',
        targetPlaceholder: 'Optional target (e.g. 80% fill rate)'
      };
    }
    return {
      badge: 'Financial Audit AI',
      title: 'AI Report Analyzer',
      subtitle: 'Revenue insights & target attainment plan',
      description: 'Audit platform commissions, GMV, freelancer payouts, and get an AI target attainment plan to close your revenue gap.',
      targetPlaceholder: 'Optional target (e.g. 100000)'
    };
  }

  onPageChange(page: number) {
    this.currentPage = page;
  }

  onPageSizeChange(size: number) {
    this.pageSize = size;
    this.currentPage = 1;
  }

  constructor(
    private route: ActivatedRoute,
    private adminService: AdminService,
    private aiIntelligenceService: AiIntelligenceService,
    private toastService: ToastService
  ) { }

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      this.reportId = params.get('id');
      if (this.reportId) {
        this.resetAiAnalysis();
        this.fetchReportData();
      }
    });
  }

  ngOnDestroy(): void {
    this.aiAnalysisSub?.unsubscribe();
  }

  fetchReportData() {
    this.isLoading = true;
    this.resetAiAnalysis();
    this.adminService.getReportData(this.reportId!, this.periodControl).subscribe({
      next: (res) => {
        if (res.success) {
          this.report = res.report;
          this.data = res.data;
          this.setupTableColumns();
          // Use setTimeout to wait for the DOM to render the canvas before drawing the chart
          setTimeout(() => this.renderChart(), 0);
        }
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error fetching report data', err);
        this.isLoading = false;
      }
    });
  }

  onPeriodChange(val: string) {
    this.periodControl = val;
    this.fetchReportData();
  }

  // =========================================================
  // LIVE AI REPORT ANALYZER AGENT (ON-DEMAND BUTTON TRIGGER)
  // GET /api/v1/agents/th/report-analyzer/{report_id}
  // =========================================================

  triggerAiReportAnalysis(): void {
    const id = this.report?._id || this.report?.id || this.reportId;
    if (!id) {
      this.toastService.show('Report ID is missing.', 'warning');
      return;
    }

    this.aiAnalysisSub?.unsubscribe();
    this.aiAnalysisError = null;
    this.isAnalyzingReport = true;

    const mappedPeriod = this.mapPeriodForAnalyzer(this.periodControl);
    const parsedTarget = this.customTargetValue.trim()
      ? Number(this.customTargetValue.replace(/[^0-9.]/g, ''))
      : null;

    this.aiAnalysisSub = this.aiIntelligenceService
      .analyzeAdminReport(String(id), {
        period: mappedPeriod,
        target_value: parsedTarget && !isNaN(parsedTarget) && parsedTarget > 0 ? parsedTarget : null,
        role: 'admin'
      })
      .subscribe({
        next: (response) => {
          this.isAnalyzingReport = false;
          if (response?.success && response?.data) {
            this.aiReportAnalysis = response.data;
            this.toastService.show(
              response.message || 'AI report analysis generated.',
              'success'
            );
          }
        },
        error: (err) => {
          this.isAnalyzingReport = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiAnalysisError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  private resetAiAnalysis(): void {
    this.aiAnalysisSub?.unsubscribe();
    this.aiAnalysisSub = null;
    this.aiReportAnalysis = null;
    this.aiAnalysisError = null;
    this.isAnalyzingReport = false;
  }

  private mapPeriodForAnalyzer(period: string): ReportAnalyzerPeriod {
    const p = (period || 'yearly').toLowerCase();
    if (p === 'monthly') return 'monthly';
    if (p === 'quarterly' || p === 'q1' || p === 'q2' || p === 'q3' || p === 'q4') {
      return 'quarterly';
    }
    return 'yearly';
  }

  getHealthToneClass(tone?: string): string {
    const t = (tone || '').toLowerCase();
    if (t === 'positive' || t === 'success') return 'health-high';
    if (t === 'danger' || t === 'negative') return 'health-low';
    return 'health-med';
  }

  getKpiToneClass(tone?: string): string {
    const t = (tone || '').toLowerCase();
    if (t === 'positive' || t === 'success') return 'text-success';
    if (t === 'warning') return 'text-warning-dark';
    if (t === 'danger' || t === 'negative') return 'text-danger';
    if (t === 'info') return 'text-primary';
    return 'text-dark';
  }

  getImpactBadgeClass(impact?: string): string {
    const imp = (impact || '').toLowerCase();
    if (imp.includes('high')) return 'impact-high';
    if (imp.includes('low')) return 'impact-low';
    return 'impact-medium';
  }

  downloadReport() {
    const id = this.report?._id || this.report?.id;
    if (!id) return;

    this.isDownloading = true;
    this.adminService.downloadReportFile(id).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const filename = (this.report?.title || 'report').replace(/[^a-z0-9]/gi, '_').toLowerCase();
        a.download = `${filename}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        this.toastService.show('Report downloaded successfully!', 'success');
        this.isDownloading = false;
      },
      error: (err) => {
        console.error('Download error:', err);
        this.toastService.show('Failed to download report.', 'error');
        this.isDownloading = false;
      }
    });
  }

  setupTableColumns() {
    if (!this.data || !this.data.tableHeaders) return;
    this.tableColumns = this.data.tableHeaders.map((header: any) => {
      return {
        field: header.key,
        headerName: header.label,
        cellTemplate: this.cellTemplate,
        flexGrow: 1
      };
    });
  }

  renderChart() {
    if (!this.data || !this.data.chartData || !this.chartCanvas) return;

    if (this.chart) {
      this.chart.destroy();
    }

    const labels = this.data.chartData.map((d: any) => d.monthName);

    let dataset1Label = 'Value 1';
    let dataset2Label = 'Value 2';

    if (this.report.category === 'Users') {
      dataset1Label = 'Clients Joined';
      dataset2Label = 'Freelancers Joined';
    } else if (this.report.category === 'Contracts') {
      dataset1Label = 'Total Contracts';
      dataset2Label = 'Completed Contracts';
    } else {
      dataset1Label = 'Total Volume (₹)';
      dataset2Label = 'Commissions (₹)';
    }

    const data1 = this.data.chartData.map((d: any) => d.value1);
    const data2 = this.data.chartData.map((d: any) => d.value2);

    this.chart = new Chart(this.chartCanvas.nativeElement, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: dataset1Label,
            data: data1,
            borderColor: '#0d6efd',
            backgroundColor: 'rgba(13, 110, 253, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.4
          },
          {
            label: dataset2Label,
            data: data2,
            borderColor: '#198754',
            backgroundColor: 'rgba(25, 135, 84, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' }
        },
        scales: {
          y: { beginAtZero: true }
        }
      }
    });
  }

  isBadge(val: any): boolean {
    if (typeof val !== 'string') return false;
    const v = val.toLowerCase();
    return ['draft', 'open', 'in progress', 'completed', 'closed', 'client', 'freelancer', 'active', 'inactive', 'suspended', 'banned'].includes(v);
  }
}
