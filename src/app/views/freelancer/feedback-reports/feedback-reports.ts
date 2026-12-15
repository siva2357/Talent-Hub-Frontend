import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FeedbackService } from '../../../core/services/feedback.service';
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
export class FeedbackReports implements OnInit {
  contractId: string = '';
  feedbackData: any = null;
  isLoading = true;
  isRefreshingAi = false;
  error: string | null = null;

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
    private feedbackService: FeedbackService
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

  // Static AI Feedback Summary & Score preview (ready to connect to Gen AI feedback analysis API)
  get aiFeedbackAnalysis(): {
    overallScore: number;
    tierLabel: string;
    tierIcon: string;
    tierClass: string;
    trustSignal: string;
    summary: string;
    categoryScores: { label: string; score: number }[];
    topStrength: string;
    growthTip: string;
  } {
    const categories = this.feedbackData?.categories || {};
    const pros: string[] = Array.isArray(this.feedbackData?.pros) ? this.feedbackData.pros : [];
    const cons: string[] = Array.isArray(this.feedbackData?.cons) ? this.feedbackData.cons : [];
    const comments: string = this.feedbackData?.clientComments || '';
    const numericRating = Number(this.feedbackData?.overallRating) || 0;

    const categoryScores = this.categoriesConfig.map(cat => {
      const text = String(categories[cat.key] || '');
      return {
        label: cat.title.replace(' (Quality)', ''),
        score: this.scoreFeedbackText(text, numericRating)
      };
    });

    const avgCatScore = Math.round(
      categoryScores.reduce((sum, item) => sum + item.score, 0) / Math.max(1, categoryScores.length)
    );
    const prosBoost = Math.min(8, pros.length * 3);
    const consPenalty = Math.min(18, cons.length * 5);
    const overallScore = numericRating > 0
      ? Math.max(20, Math.min(99, Math.round(numericRating * 20)))
      : Math.max(25, Math.min(98, avgCatScore + prosBoost - consPenalty));

    let tierLabel = 'Top Performer';
    let tierIcon = 'bi-shield-fill-check';
    let tierClass = 'tier-high';
    let trustSignal = 'High Trust';

    if (overallScore < 55) {
      tierLabel = 'Needs Focus';
      tierIcon = 'bi-shield-fill-x';
      tierClass = 'tier-low';
      trustSignal = 'Caution';
    } else if (overallScore < 78) {
      tierLabel = 'Strong & Growing';
      tierIcon = 'bi-shield-fill-exclamation';
      tierClass = 'tier-medium';
      trustSignal = 'Moderate Trust';
    }

    const clientName = this.getClientName();
    const summary = comments
      ? `${clientName} highlighted strong delivery overall with an AI score of ${overallScore}/100. Your review reflects ${pros.length || 'solid'} noted strength(s) and ${cons.length} improvement area(s) across quality, communication, and timeliness.`
      : `Based on the 5 client category evaluations, your contract performance scores ${overallScore}/100 (${tierLabel}), strengthening your credibility for upcoming high-value contracts.`;

    const topStrength = pros.length > 0
      ? pros.slice(0, 2).join(', ')
      : 'Consistent professionalism and reliable milestone communication throughout delivery.';

    const growthTip = cons.length > 0
      ? `Address "${cons[0]}" proactively in your next contract diary updates to push future scores past 95/100.`
      : 'Keep documenting phase deliverables and edge-case checks early to maintain top-tier client trust.';

    return {
      overallScore,
      tierLabel,
      tierIcon,
      tierClass,
      trustSignal,
      summary,
      categoryScores,
      topStrength,
      growthTip
    };
  }

  refreshAiSummary(): void {
    this.isRefreshingAi = true;
    // Static UI preview — ready to wire to Gen AI feedback summary API
    setTimeout(() => {
      this.isRefreshingAi = false;
    }, 550);
  }

  private scoreFeedbackText(text: string, fallbackRating: number): number {
    if (!text.trim()) {
      return fallbackRating > 0 ? Math.round(fallbackRating * 20) : 78;
    }
    const lower = text.toLowerCase();
    const pos = ['great', 'excellent', 'good', 'fast', 'timely', 'on time', 'professional', 'clean', 'reliable', 'clear', 'responsive', 'quality', 'strong', 'well', 'smooth', 'helpful'];
    const neg = ['late', 'delay', 'missed', 'poor', 'bad', 'slow', 'bug', 'issue', 'unresponsive', 'incomplete', 'rework', 'problem'];
    const posHits = pos.filter(k => lower.includes(k)).length;
    const negHits = neg.filter(k => lower.includes(k)).length;
    return Math.max(35, Math.min(98, 76 + posHits * 6 - negHits * 11));
  }
}
