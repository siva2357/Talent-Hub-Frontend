import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { StatCard, StatCardData } from '../../../library/shared/components/stat-card/stat-card';

export type MeetingAnalysisMode = 'interview' | 'contract-progress';

interface MeetingNoteChapter {
  timestamp: string;
  topic: string;
  speaker: string;
  points: string[];
}

interface ActionItem {
  id: number;
  task: string;
  owner: 'Client' | 'Freelancer';
  due: string;
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
}

interface CompetencyScore {
  label: string;
  score: number;
  note: string;
}

interface RiskBlocker {
  title: string;
  severity: 'Low' | 'Medium' | 'High';
  mitigation: string;
}

interface ModeReportData {
  badgeText: string;
  meetingTitle: string;
  contractTitle: string;
  participantName: string;
  participantRole: string;
  meetingDate: string;
  duration: string;
  verdictLabel: string;
  verdictVariant: 'success' | 'primary' | 'warning';
  stats: StatCardData[];
  executiveSummary: string;
  notes: MeetingNoteChapter[];
  actionItems: ActionItem[];
  clientTalkPercent: number;
  freelancerTalkPercent: number;
  sentimentLabel: string;
  sentimentScore: number;
  competencies?: CompetencyScore[];
  strengths?: string[];
  followUpQuestions?: string[];
  decisions?: string[];
  risks?: RiskBlocker[];
  nextStepTitle: string;
  nextStepText: string;
}

@Component({
  selector: 'app-meeting-analysis-report',
  standalone: true,
  imports: [CommonModule, RouterModule, Button, Badge, StatCard],
  templateUrl: './meeting-analysis-report.html',
  styleUrl: './meeting-analysis-report.css'
})
export class MeetingAnalysisReport implements OnInit {
  meetingId: string | null = null;
  activeMode: MeetingAnalysisMode = 'interview';
  isRegenerating = false;

  private customContractTitle = '';
  private customParticipant = '';

  readonly reports: Record<MeetingAnalysisMode, ModeReportData> = {
    interview: {
      badgeText: 'AI Interview Analysis',
      meetingTitle: 'Technical & Portfolio Evaluation Call',
      contractTitle: 'Full-Stack TalentHub Web Application',
      participantName: 'Aarav Mehta',
      participantRole: 'Freelancer Candidate',
      meetingDate: 'Dec 15, 2026 · 11:00 AM',
      duration: '38 mins',
      verdictLabel: 'Strong Hire',
      verdictVariant: 'success',
      stats: [
        { title: 'OVERALL MATCH', value: '89 / 100', icon: 'bi bi-stars' },
        { title: 'TECHNICAL SCORE', value: '92%', icon: 'bi bi-code-slash' },
        { title: 'COMMUNICATION', value: '87%', icon: 'bi bi-chat-dots' },
        { title: 'AI VERDICT', value: 'Strong Hire', icon: 'bi bi-shield-check' }
      ],
      executiveSummary:
        'The candidate demonstrated strong hands-on mastery of Angular, REST APIs, and responsive UI architecture. They walked through two comparable production projects clearly, asked thoughtful scoping questions about milestone deliverables, and aligned realistically with the 6-week timeline.',
      notes: [
        {
          timestamp: '00:00 – 09:20',
          topic: 'Background & Portfolio Walkthrough',
          speaker: 'Freelancer',
          points: [
            'Presented a multi-role SaaS dashboard built with Angular and Node.js with clean modular components.',
            'Explained performance optimizations that reduced initial bundle load by ~30%.'
          ]
        },
        {
          timestamp: '09:20 – 22:45',
          topic: 'Technical Deep Dive & Architecture Approach',
          speaker: 'Client & Freelancer',
          points: [
            'Proposed phased delivery: UI foundation first, followed by API integrations and QA hardening.',
            'Clearly articulated auth guard flows, error handling, and responsive breakpoint strategy.'
          ]
        },
        {
          timestamp: '22:45 – 38:00',
          topic: 'Timeline, Availability & Next Steps',
          speaker: 'Client',
          points: [
            'Confirmed 30–35 hrs/week availability starting next Monday with twice-weekly async diary updates.',
            'Agreed on a 3-phase milestone structure aligned with the proposed contract budget.'
          ]
        }
      ],
      competencies: [
        { label: 'Technical Depth & Architecture', score: 92, note: 'Strong Angular component design and backend integration fluency.' },
        { label: 'Problem Solving & Tradeoffs', score: 89, note: 'Proactively surfaced edge cases around responsive tables and state handling.' },
        { label: 'Communication & Clarity', score: 87, note: 'Structured answers with concise explanations and zero jargon overload.' },
        { label: 'Timeline & Scope Alignment', score: 88, note: 'Realistic milestone breakdown matching client delivery expectations.' }
      ],
      strengths: [
        'Verified production experience matching the exact tech stack.',
        'Proactive about defining acceptance criteria before coding.',
        'Clear weekly communication cadence and realistic estimates.'
      ],
      followUpQuestions: [
        'Confirm preferred testing coverage expectations before Phase 1 kickoff.',
        'Share sample Figma screens or reference repo ahead of contract offer.'
      ],
      actionItems: [
        { id: 1, task: 'Shortlist candidate and prepare formal contract offer', owner: 'Client', due: 'Today', priority: 'High', completed: false },
        { id: 2, task: 'Share detailed Phase 1 scope & API docs', owner: 'Client', due: 'Tomorrow', priority: 'Medium', completed: false },
        { id: 3, task: 'Confirm start date and milestone breakdown', owner: 'Freelancer', due: 'Dec 17', priority: 'High', completed: true }
      ],
      clientTalkPercent: 38,
      freelancerTalkPercent: 62,
      sentimentLabel: 'Highly Positive',
      sentimentScore: 91,
      nextStepTitle: 'Ready to Move Forward?',
      nextStepText: 'AI interview signals indicate high delivery confidence. You can shortlist this freelancer and issue a contract offer.'
    },
    'contract-progress': {
      badgeText: 'AI Contract Progress Analysis',
      meetingTitle: 'Phase 2 Milestone Review & Sprint Sync',
      contractTitle: 'Full-Stack TalentHub Web Application',
      participantName: 'Aarav Mehta',
      participantRole: 'Assigned Freelancer',
      meetingDate: 'Dec 15, 2026 · 04:00 PM',
      duration: '29 mins',
      verdictLabel: 'On Track',
      verdictVariant: 'primary',
      stats: [
        { title: 'DELIVERY HEALTH', value: '93%', icon: 'bi bi-activity' },
        { title: 'PHASE STATUS', value: 'On Track', icon: 'bi bi-check2-circle' },
        { title: 'ACTION ITEMS', value: '4 Logged', icon: 'bi bi-list-check' },
        { title: 'BLOCKERS', value: '1 Minor', icon: 'bi bi-exclamation-triangle' }
      ],
      executiveSummary:
        'Phase 2 core deliverables are ~85% complete and tracking ahead of the milestone deadline. The freelancer demoed the dashboard analytics and invoice export flow live. One minor dependency on updated staging API credentials was identified and assigned to the client to keep Phase 2 approval on schedule.',
      notes: [
        {
          timestamp: '00:00 – 11:10',
          topic: 'Live Demo of Phase 2 Deliverables',
          speaker: 'Freelancer',
          points: [
            'Demonstrated responsive client financial summary, invoice table, and mobile list layouts.',
            'Confirmed all Phase 2 acceptance criteria items are tested on desktop and mobile breakpoints.'
          ]
        },
        {
          timestamp: '11:10 – 21:00',
          topic: 'Client Feedback & Minor Adjustments',
          speaker: 'Client',
          points: [
            'Requested larger doughnut chart sizing and clearer funding status messaging.',
            'Approved the updated UI button styling and layout hierarchy for production.'
          ]
        },
        {
          timestamp: '21:00 – 29:00',
          topic: 'Dependencies & Phase Submission Plan',
          speaker: 'Client & Freelancer',
          points: [
            'Freelancer will submit final Phase 2 package in Contract Diary by Friday 5:00 PM.',
            'Phase 3 (AI backend integration & final QA) kickoff scheduled right after Phase 2 sign-off.'
          ]
        }
      ],
      decisions: [
        'Approved Phase 2 UI layout refinements with no change to phase budget.',
        'Agreed to bundle invoice PDF export checks into Friday’s Phase 2 submission.',
        'Confirmed Phase 3 will focus on live Gen AI endpoint wiring and end-to-end verification.'
      ],
      risks: [
        {
          title: 'Staging API key pending for final integration check',
          severity: 'Medium',
          mitigation: 'Client to share staging credentials by tomorrow noon so testing stays unblocked.'
        },
        {
          title: 'Tight turnaround before Phase 3 kickoff',
          severity: 'Low',
          mitigation: 'Pre-share Phase 3 acceptance checklist ahead of Friday review.'
        }
      ],
      actionItems: [
        { id: 101, task: 'Share updated staging API credentials with freelancer', owner: 'Client', due: 'Tomorrow', priority: 'High', completed: false },
        { id: 102, task: 'Apply UI polish refinements from sync feedback', owner: 'Freelancer', due: 'Dec 17', priority: 'High', completed: true },
        { id: 103, task: 'Upload Phase 2 deliverables to Contract Diary', owner: 'Freelancer', due: 'Dec 18', priority: 'Medium', completed: false },
        { id: 104, task: 'Review submission & release Phase 2 milestone payment', owner: 'Client', due: 'Dec 19', priority: 'Medium', completed: false }
      ],
      clientTalkPercent: 46,
      freelancerTalkPercent: 54,
      sentimentLabel: 'Collaborative & Aligned',
      sentimentScore: 94,
      nextStepTitle: 'Keep Milestone Momentum',
      nextStepText: 'All progress notes and action items are captured. Resolve the staging credential item to ensure smooth Phase 2 sign-off.'
    }
  };

  constructor(private route: ActivatedRoute) { }

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      this.meetingId = params.get('id');
    });

    this.route.queryParamMap.subscribe(query => {
      const modeParam = query.get('mode')?.toLowerCase();
      if (modeParam === 'contract' || modeParam === 'contract-progress') {
        this.activeMode = 'contract-progress';
      } else if (modeParam === 'interview') {
        this.activeMode = 'interview';
      }

      this.customContractTitle = query.get('title') || '';
      this.customParticipant = query.get('participant') || '';
    });
  }

  get currentReport(): ModeReportData {
    const base = this.reports[this.activeMode];
    return {
      ...base,
      contractTitle: this.customContractTitle || base.contractTitle,
      participantName: this.customParticipant || base.participantName
    };
  }

  switchMode(mode: MeetingAnalysisMode): void {
    this.activeMode = mode;
  }

  toggleActionItem(item: ActionItem): void {
    item.completed = !item.completed;
  }

  regenerateReport(): void {
    this.isRegenerating = true;
    // Static UI preview — ready to wire to Gen AI meeting transcript/notes endpoint
    setTimeout(() => {
      this.isRegenerating = false;
    }, 600);
  }

  getPriorityBadgeVariant(priority: string): 'danger' | 'warning' | 'secondary' {
    if (priority === 'High') return 'danger';
    if (priority === 'Medium') return 'warning';
    return 'secondary';
  }
}
