import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { FeedbackService } from '../../../core/services/feedback.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import { FeedbackSummaryResponseData } from '../../../core/models/ai-intelligence.model';
import { Button } from '../../../library/ui/components/button/button';

export interface FeedbackCategoryItem {
  key: string;
  title: string;
  icon: string;
  iconBg: string;
  iconColor: string;
  description: string;
}

@Component({
  selector: 'app-feedback-reports',
  standalone: true,
  imports: [CommonModule, RouterModule, Button],
  templateUrl: './feedback-reports.html',
  styleUrl: './feedback-reports.css'
})
export class FeedbackReports implements OnInit, OnDestroy {
  contractId: string = '';
  feedbackData: any = null;
  isLoading = true;
  error: string | null = null;

  // On-demand AI Feedback Summary state (triggered only via button click)
  aiSummaryData: FeedbackSummaryResponseData | null = null;
  isLoadingAiSummary = false;
  isRefreshingAi = false;
  aiSummaryError: string | null = null;
  private aiSummarySub: Subscription | null = null;

  categoriesConfig = [
    {
      key: 'qualityOfWork',
      title: 'Resolved Fully (Quality)',
      icon: 'bi-patch-check-fill',
      iconBg: 'bg-primary-subtle',
      iconColor: 'text-primary'
    },
    {
      key: 'requirementsAndDeliverables',
      title: 'Work Commitment',
      icon: 'bi-award-fill',
      iconBg: 'bg-success-subtle',
      iconColor: 'text-success'
    },
    {
      key: 'communication',
      title: 'Communication',
      icon: 'bi-chat-dots-fill',
      iconBg: 'bg-info-subtle',
      iconColor: 'text-info'
    },
    {
      key: 'timeliness',
      title: 'On-Time Delivery',
      icon: 'bi-clock-history',
      iconBg: 'bg-warning-subtle',
      iconColor: 'text-warning'
    },
    {
      key: 'behaviorAndProfessionalism',
      title: 'Professional Behavior',
      icon: 'bi-person-check-fill',
      iconBg: 'bg-purple-subtle',
      iconColor: 'text-purple'
    }
  ];

  constructor(
    private route: ActivatedRoute,
    private feedbackService: FeedbackService,
    private aiIntelligenceService: AiIntelligenceService,
    private toastService: ToastService
  ) { }

  ngOnInit(): void {
    this.contractId = this.route.snapshot.paramMap.get('id') || '';
    if (this.contractId) {
      this.fetchFeedback();
    } else {
      this.error = "No contract ID provided.";
      this.isLoading = false;
    }
  }

  ngOnDestroy(): void {
    this.aiSummarySub?.unsubscribe();
  }

  fetchFeedback(): void {
    this.isLoading = true;
    this.feedbackService.getFeedbackByContract(this.contractId).subscribe({
      next: (res) => {
        if (res.success && res.feedback) {
          this.feedbackData = res.feedback;
        } else {
          this.error = "Feedback not found.";
        }
        this.isLoading = false;
      },
      error: (err) => {
        console.error(err);
        this.error = "Failed to load feedback or feedback does not exist.";
        this.isLoading = false;
      }
    });
  }

  getClientName(): string {
    return this.feedbackData?.clientId?.registrationDetails?.fullName || 'Client';
  }

  getClientInitials(): string {
    const name = this.getClientName();
    if (!name || name === 'Client') return 'CL';
    return name
      .split(' ')
      .map(part => part[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  }

  getCategoryFeedback(key: string): string {
    if (!this.feedbackData?.categories) return 'No feedback provided for this category.';
    return this.feedbackData.categories[key] || 'No feedback provided for this category.';
  }

  getOverallRatingText(rating: number): string {
    if (rating >= 4.5) return 'Excellent';
    if (rating >= 4.0) return 'Very Good';
    if (rating >= 3.0) return 'Good';
    if (rating >= 2.0) return 'Needs Attention';
    return 'Poor';
  }

  getOverallRatingColorClass(rating: number): string {
    if (rating >= 4.5) return 'text-success';
    if (rating >= 4.0) return 'text-success';
    if (rating >= 3.0) return 'text-warning';
    if (rating >= 2.0) return 'text-danger';
    return 'text-danger';
  }

  // =========================================================
  // AI FEEDBACK SUMMARY AGENT (ON-DEMAND BUTTON TRIGGER)
  // =========================================================

  triggerAiFeedbackSummary(): void {
    this.loadAiFeedbackSummary(!!this.aiSummaryData);
  }

  refreshAiSummary(): void {
    this.loadAiFeedbackSummary(true);
  }

  private loadAiFeedbackSummary(isRefresh: boolean): void {
    if (!this.contractId) {
      this.toastService.show('Contract ID is missing.', 'warning');
      return;
    }

    this.aiSummarySub?.unsubscribe();
    this.aiSummaryError = null;

    if (isRefresh) {
      this.isRefreshingAi = true;
    } else {
      this.isLoadingAiSummary = true;
    }

    this.aiSummarySub = this.aiIntelligenceService
      .getFeedbackSummary(this.contractId)
      .subscribe({
        next: (response) => {
          this.isLoadingAiSummary = false;
          this.isRefreshingAi = false;

          if (response?.success && response?.data) {
            this.aiSummaryData = response.data;
            this.toastService.show(
              response.message || 'AI Feedback Summary generated.',
              'success'
            );
          }
        },
        error: (err) => {
          this.isLoadingAiSummary = false;
          this.isRefreshingAi = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiSummaryError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  getBadgeTierClass(tone?: string, score: number = 0): string {
    const t = (tone || '').toLowerCase();
    if (t === 'positive' || t === 'success') return 'tier-high';
    if (t === 'warning' || t === 'medium') return 'tier-medium';
    if (t === 'negative' || t === 'danger') return 'tier-low';
    if (score >= 78) return 'tier-high';
    if (score >= 55) return 'tier-medium';
    return 'tier-low';
  }

  getBadgeTierIcon(tone?: string, score: number = 0): string {
    const tierClass = this.getBadgeTierClass(tone, score);
    if (tierClass === 'tier-high') return 'bi-shield-fill-check';
    if (tierClass === 'tier-medium') return 'bi-shield-fill-exclamation';
    return 'bi-shield-fill-x';
  }
}
