import { Component, OnInit, TemplateRef, ViewChild, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ContractDiaryService } from '../../../core/services/contract-diary.service';
import { TokenService } from '../../../core/services/token.service';

import { Table } from '../../../library/ui/components/table/table';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { Dropdown } from '../../../library/ui/components/dropdown/dropdown';
import { StatCard } from '../../../library/shared/components/stat-card/stat-card';
import { DropdownItem, StatCardData, TableColumn } from '../../../core/models/ui.model';

@Component({
  selector: 'app-contract-diary',
  standalone: true,
  imports: [CommonModule, RouterModule, Table, Button, Badge, Dropdown, StatCard],
  templateUrl: './contract-diary.html',
  styleUrl: './contract-diary.css'
})
export class ContractDiary implements OnInit, AfterViewInit {
  contractId: string = '';
  diary: any = null;
  isLoading: boolean = true;
  isRefreshingSummary: boolean = false;
  error: string | null = null;
  userRole: string = '';

  @ViewChild('noTemplate', { static: true }) noTemplate!: TemplateRef<any>;
  @ViewChild('phaseDetailsTemplate', { static: true }) phaseDetailsTemplate!: TemplateRef<any>;
  @ViewChild('statusTemplate', { static: true }) statusTemplate!: TemplateRef<any>;
  @ViewChild('budgetTemplate', { static: true }) budgetTemplate!: TemplateRef<any>;
  @ViewChild('dueDateTemplate', { static: true }) dueDateTemplate!: TemplateRef<any>;
  @ViewChild('actionTemplate', { static: true }) actionTemplate!: TemplateRef<any>;

  columns: TableColumn[] = [
    { field: 'no', headerName: 'No.' },
    { field: 'phaseDetails', headerName: 'Phase Details' },
    { field: 'status', headerName: 'Status' },
    { field: 'budget', headerName: 'Budget' },
    { field: 'dueDate', headerName: 'Due Date' },
    { field: 'action', headerName: 'Action' }
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private diaryService: ContractDiaryService,
    private tokenService: TokenService
  ) { }

  ngOnInit(): void {
    this.userRole = this.tokenService.getRole()?.toLowerCase() || 'freelancer';

    this.route.paramMap.subscribe(params => {
      const idParam = params.get('id');
      this.route.queryParamMap.subscribe(queryParams => {
        const queryId = queryParams.get('contractId');
        this.contractId = idParam || queryId || '';

        if (this.contractId) {
          this.loadDiary();
        } else {
          this.error = 'No contract ID provided in route.';
          this.isLoading = false;
        }
      });
    });
  }

  loadDiary(): void {
    this.isLoading = true;
    this.error = null;

    this.diaryService.getFreelancerDiary(this.contractId).subscribe({
      next: (res) => {
        if (res.success) {
          this.diary = res.diary;
          if (res.contract && this.diary && this.diary.contractId) {
            this.diary.contractId.funded = res.contract.funded || 0;
          }
        } else {
          this.error = res.message || 'Failed to load contract diary';
        }
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error fetching diary:', err);
        this.error = 'Failed to load contract diary. Please try again later.';
        this.isLoading = false;
      }
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.columns[0].cellTemplate = this.noTemplate;
      this.columns[1].cellTemplate = this.phaseDetailsTemplate;
      this.columns[2].cellTemplate = this.statusTemplate;
      this.columns[3].cellTemplate = this.budgetTemplate;
      this.columns[4].cellTemplate = this.dueDateTemplate;
      this.columns[5].cellTemplate = this.actionTemplate;
      this.columns = [...this.columns];
    });
  }

  getDropdownItems(phase: any): DropdownItem[] {
    const items: DropdownItem[] = [
      { label: 'Phase Details', value: 'details', icon: 'bi bi-info-circle' }
    ];
    return items;
  }

  onDropdownAction(item: DropdownItem, phase: any): void {
    if (item.value === 'details') {
      this.router.navigate(['/contract-phase-details', phase._id], { queryParams: { contractId: this.contractId } });
    }
  }

  getBadgeVariant(status: string): 'success' | 'primary' | 'secondary' | 'warning' | 'danger' | 'info' | 'purple' {
    const s = status?.toLowerCase() || '';
    if (s === 'completed' || s === 'approved') return 'success';
    if (s === 'in-progress' || s === 'active') return 'primary';
    if (s === 'changes-requested' || s === 'revision-requested') return 'warning';
    if (s === 'submitted' || s === 'under-review') return 'info';
    return 'secondary';
  }

  get stats(): StatCardData[] {
    const budget = this.diary?.contractId?.estimatedBudget || 0;
    const spent = this.diary?.contractId?.spent || 0;
    const remaining = Math.max(0, budget - spent);
    const totalPhases = this.diary?.phases?.length || 0;

    return [
      { title: 'TOTAL BUDGET', value: `₹${budget.toLocaleString('en-IN')}`, icon: 'bi bi-wallet2' },
      { title: 'EARNED SO FAR', value: `₹${spent.toLocaleString('en-IN')}`, icon: 'bi bi-cash-stack' },
      { title: 'REMAINING AMOUNT', value: `₹${remaining.toLocaleString('en-IN')}`, icon: 'bi bi-house-door' },
      { title: 'TOTAL PHASES', value: totalPhases, icon: 'bi bi-diagram-3' }
    ];
  }

  getOverallProgress(): number {
    if (!this.diary || !this.diary.phases || this.diary.phases.length === 0) return 0;
    const completed = this.diary.phases.filter((p: any) => {
      const s = p.status?.toLowerCase();
      return s === 'approved' || s === 'completed';
    }).length;
    return Math.round((completed / this.diary.phases.length) * 100);
  }

  get progressMetrics(): {
    totalPhases: number;
    approvedCount: number;
    activeCount: number;
    pendingCount: number;
    approvedPercent: number;
    activePercent: number;
    pendingPercent: number;
    earnedPercent: number;
    healthLabel: string;
    healthClass: string;
    nextStep: string;
  } {
    const phases: any[] = this.diary?.phases || [];
    const totalPhases = phases.length;

    const approvedCount = phases.filter(p => ['approved', 'completed'].includes(p.status?.toLowerCase())).length;
    const activeCount = phases.filter(p => ['in-progress', 'submitted', 'under-review'].includes(p.status?.toLowerCase())).length;
    const pendingCount = Math.max(0, totalPhases - approvedCount - activeCount);

    const toPct = (count: number) => (totalPhases > 0 ? Math.round((count / totalPhases) * 100) : 0);

    const budget = this.diary?.contractId?.estimatedBudget || 0;
    const spent = this.diary?.contractId?.spent || 0;
    const earnedPercent = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;

    const revisionPhase = phases.find(p => ['revision-requested', 'changes-requested'].includes(p.status?.toLowerCase()));
    const inProgressPhase = phases.find(p => ['in-progress', 'pending', 'created'].includes(p.status?.toLowerCase()));
    const submittedPhase = phases.find(p => ['submitted', 'under-review'].includes(p.status?.toLowerCase()));

    let healthLabel = 'Awaiting Phases';
    let healthClass = 'text-secondary';
    let nextStep = 'Wait for the client to define the first milestone phase before submitting deliverables.';

    if (totalPhases > 0) {
      if (approvedCount === totalPhases) {
        healthLabel = 'Completed';
        healthClass = 'text-success';
        nextStep = 'All contract phases are approved! Review your earnings and check your Client Feedback Report.';
      } else if (revisionPhase) {
        healthLabel = 'Revision Needed';
        healthClass = 'text-warning';
        nextStep = `Address the requested changes for "${revisionPhase.name}" and resubmit updated deliverables promptly.`;
      } else if (inProgressPhase) {
        healthLabel = 'In Progress';
        healthClass = 'text-primary';
        nextStep = `Complete and submit deliverables for "${inProgressPhase.name}" before its due date to unlock the next payout.`;
      } else if (submittedPhase) {
        healthLabel = 'Under Review';
        healthClass = 'text-info';
        nextStep = `"${submittedPhase.name}" is awaiting client review—stay available for any quick clarifications.`;
      } else {
        healthLabel = 'On Track';
        healthClass = 'text-success';
        nextStep = 'Keep delivering phases ahead of schedule to maintain strong client trust.';
      }
    }

    return {
      totalPhases,
      approvedCount,
      activeCount,
      pendingCount,
      approvedPercent: toPct(approvedCount),
      activePercent: toPct(activeCount),
      pendingPercent: toPct(pendingCount),
      earnedPercent,
      healthLabel,
      healthClass,
      nextStep
    };
  }

  get aiProgressSummary(): string {
    const m = this.progressMetrics;
    const title = this.diary?.contractId?.contractTitle || 'this contract';

    if (m.totalPhases === 0) {
      return `No phases have been added to ${title} yet. Once the client sets up phases, AI will summarize your delivery pace, unlocked earnings, and next actions here.`;
    }

    if (m.approvedCount === m.totalPhases) {
      return `Great work! You have completed 100% of ${title} across all ${m.totalPhases} phase(s), unlocking ${m.earnedPercent}% of the total contract budget.`;
    }

    return `You are ${this.getOverallProgress()}% through ${title} (${m.approvedCount} of ${m.totalPhases} phases approved), with ${m.activeCount} active/submitted phase(s) and ${m.earnedPercent}% of contract earnings released so far.`;
  }

  refreshAiSummary(): void {
    this.isRefreshingSummary = true;
    // Static UI preview — ready to wire to Gen AI freelancer contract progress endpoint
    setTimeout(() => {
      this.isRefreshingSummary = false;
    }, 550);
  }

  isFunded(): boolean {
    return !!(this.diary?.contractId?.funded && this.diary?.contractId?.funded > 0);
  }

  goToManageContracts(): void {
    this.router.navigate(['/my-contracts']);
  }
}
