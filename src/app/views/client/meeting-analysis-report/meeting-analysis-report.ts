import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { StatCard, StatCardData } from '../../../library/shared/components/stat-card/stat-card';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import {
  MeetingInsightsActionItem,
  MeetingInsightsResponseData
} from '../../../core/models/ai-intelligence.model';

interface TrackedActionItem extends MeetingInsightsActionItem {
  completed: boolean;
}

@Component({
  selector: 'app-meeting-analysis-report',
  standalone: true,
  imports: [CommonModule, RouterModule, Button, Badge, StatCard],
  templateUrl: './meeting-analysis-report.html',
  styleUrl: './meeting-analysis-report.css'
})
export class MeetingAnalysisReport implements OnInit {
  private route = inject(ActivatedRoute);
  private aiService = inject(AiIntelligenceService);
  private toastService = inject(ToastService);

  sessionId = '';
  fallbackContractTitle = '';
  fallbackParticipant = '';
  fallbackMode = 'interview';

  isLoading = false;
  errorMessage = '';
  insights: MeetingInsightsResponseData | null = null;
  actionItems: TrackedActionItem[] = [];

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((query) => {
      this.fallbackMode = query.get('mode') || 'interview';
      this.fallbackContractTitle = query.get('title') || '';
      this.fallbackParticipant = query.get('participant') || '';
    });

    this.route.paramMap.subscribe((params) => {
      const id = (params.get('id') || '').trim();
      if (id && id !== this.sessionId) {
        this.sessionId = id;
        this.fetchMeetingInsights();
      }
    });
  }

  fetchMeetingInsights(): void {
    if (!this.sessionId) {
      this.errorMessage = 'No meeting session ID was provided.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.aiService.getMeetingInsights(this.sessionId).subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res.success && res.data) {
          this.insights = res.data;
          this.actionItems = (res.data.action_items || []).map((item) => ({
            ...item,
            completed: false
          }));
        } else {
          this.errorMessage = res.message || 'Could not generate AI meeting insights.';
        }
      },
      error: (err) => {
        this.isLoading = false;
        const normalized = this.aiService.extractError(err);
        this.errorMessage = normalized.message;
        this.toastService.show(normalized.message, 'error');
      }
    });
  }

  get isInterviewMeeting(): boolean {
    const type = (this.insights?.meeting_type || this.fallbackMode || '').toLowerCase();
    return type.includes('interview') || !!this.insights?.interview_evaluation;
  }

  get kpiStats(): StatCardData[] {
    if (!this.insights) return [];
    const evalData = this.insights.interview_evaluation;
    const avgEval = evalData
      ? Math.round(
          (evalData.communication_score +
            evalData.technical_clarity_score +
            evalData.role_fit_score) /
            3
        )
      : null;

    const stats: StatCardData[] = [
      {
        title: 'MEETING OUTCOME',
        value: this.insights.meeting_outcome || 'Analyzed',
        icon: 'bi bi-stars'
      },
      {
        title: 'SENTIMENT SCORE',
        value: `${this.insights.sentiment_score ?? 0}% (${this.insights.sentiment || 'Neutral'})`,
        icon: 'bi bi-emoji-smile'
      },
      {
        title: 'DURATION',
        value: this.formatDuration(this.insights.duration_seconds),
        icon: 'bi bi-clock'
      }
    ];

    if (evalData && avgEval !== null) {
      stats.push({
        title: 'INTERVIEW SCORE',
        value: `${avgEval} / 100`,
        icon: 'bi bi-shield-check'
      });
    } else {
      stats.push({
        title: 'ACTION ITEMS',
        value: `${this.actionItems.length} Task(s)`,
        icon: 'bi bi-list-check'
      });
    }

    return stats;
  }

  get interviewScoreRows(): { label: string; score: number }[] {
    const ev = this.insights?.interview_evaluation;
    if (!ev) return [];
    return [
      { label: 'Communication Clarity', score: ev.communication_score },
      { label: 'Technical Clarity & Depth', score: ev.technical_clarity_score },
      { label: 'Overall Role Fit', score: ev.role_fit_score }
    ];
  }

  get outcomeBadgeVariant(): 'success' | 'primary' | 'warning' | 'danger' | 'info' {
    const text = (this.insights?.meeting_outcome || '').toLowerCase();
    if (text.includes('strong') || text.includes('success') || text.includes('aligned') || text.includes('track')) {
      return 'success';
    }
    if (text.includes('risk') || text.includes('concern') || text.includes('fail')) {
      return 'danger';
    }
    if (text.includes('brief') || text.includes('test') || text.includes('follow')) {
      return 'warning';
    }
    return 'primary';
  }

  get hiringRecBadgeVariant(): 'success' | 'warning' | 'danger' | 'primary' {
    const rec = (this.insights?.interview_evaluation?.hiring_recommendation || '').toLowerCase();
    if (rec.includes('strong') || rec.includes('hire') && !rec.includes('no')) return 'success';
    if (rec.includes('no') || rec.includes('reject')) return 'danger';
    if (rec.includes('follow') || rec.includes('maybe') || rec.includes('needs')) return 'warning';
    return 'primary';
  }

  getPriorityBadgeVariant(priority: string): 'danger' | 'warning' | 'secondary' {
    const p = (priority || '').toLowerCase();
    if (p === 'high') return 'danger';
    if (p === 'medium') return 'warning';
    return 'secondary';
  }

  toggleActionItem(item: TrackedActionItem): void {
    item.completed = !item.completed;
  }

  formatDuration(seconds?: number): string {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }

  formatFileSize(bytes?: number | null): string {
    if (!bytes || bytes <= 0) return '';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  copyMediaUrl(): void {
    const url = this.insights?.media_url;
    if (!url || !navigator?.clipboard) return;
    navigator.clipboard.writeText(url).then(() => {
      this.toastService.show('Recording URL copied to clipboard', 'success', 2000);
    });
  }
}
