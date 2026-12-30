import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FeedbackService } from '../../../core/services/feedback.service';
import { ContractService } from '../../../core/services/contract.service';
import { InputField } from '../../../library/ui/components/input-field/input-field';
import { Button } from '../../../library/ui/components/button/button';

@Component({
  selector: 'app-submit-feedback',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, Button, InputField],
  templateUrl: './submit-feedback.html',
  styleUrl: './submit-feedback.css'
})
export class SubmitFeedback implements OnInit {
  feedbackForm!: FormGroup;
  contractId: string = '';
  freelancerId: string = '';
  isSubmitting = false;
  isAnalyzingTrust = false;
  contractDetails: any = null;

  // For rating UI (no longer used for numeric score but kept for structural consistency if needed)
  ratingHover: { [key: string]: number } = {
    qualityOfWork: 0,
    requirementsAndDeliverables: 0,
    communication: 0,
    timeliness: 0,
    behaviorAndProfessionalism: 0
  };

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
    private feedbackService: FeedbackService,
    private contractService: ContractService
  ) { }

  ngOnInit(): void {
    this.contractId = this.route.snapshot.paramMap.get('id') || '';
    if (!this.contractId) {
      this.router.navigate(['/manage-contract']);
      return;
    }

    this.initForm();
    this.fetchContractDetails();
  }

  initForm(): void {
    this.feedbackForm = this.fb.group({
      qualityOfWork: ['', [Validators.required, Validators.maxLength(500)]],
      requirementsAndDeliverables: ['', [Validators.required, Validators.maxLength(500)]],
      communication: ['', [Validators.required, Validators.maxLength(500)]],
      timeliness: ['', [Validators.required, Validators.maxLength(500)]],
      behaviorAndProfessionalism: ['', [Validators.required, Validators.maxLength(500)]],
      clientComments: ['', [Validators.required, Validators.maxLength(1000)]],
      pros: [''], // Will split by comma
      cons: ['']  // Will split by comma
    });
  }

  fetchContractDetails(): void {
    this.contractService.getClientContractById(this.contractId).subscribe({
      next: (res: any) => {
        if (res.success && res.contract) {
          this.contractDetails = res.contract;
          if (this.contractDetails.applicants && this.contractDetails.applicants.length > 0) {
            // Assuming first applicant is the hired freelancer
            this.freelancerId = this.contractDetails.applicants[0].freelancerId._id;
          }
        }
      },
      error: (err: any) => console.error(err)
    });
  }

  setRating(field: string, value: number): void {
    this.feedbackForm.get(field)?.setValue(value);
  }

  hoverRating(field: string, value: number): void {
    this.ratingHover[field] = value;
  }

  getRating(field: string): number {
    return this.feedbackForm.get(field)?.value || 0;
  }

  // Live static AI Trust Indicator preview (ready to connect to Gen AI sentiment/trust API)
  get trustPreview(): {
    hasInput: boolean;
    score: number;
    level: string;
    tier: string;
    rehireSignal: string;
    summary: string;
    recommendedFundLabel: string;
    fundingAdvice: string;
    filledCount: number;
    prosCount: number;
    consCount: number;
    icon: string;
    badgeClass: string;
    barClass: string;
    scoreTextClass: string;
  } {
    const val = this.feedbackForm?.value || {};
    const baseBudget = Number(this.contractDetails?.estimatedBudget) || 30000;
    const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

    const requiredFields = [
      val.qualityOfWork,
      val.requirementsAndDeliverables,
      val.communication,
      val.timeliness,
      val.behaviorAndProfessionalism,
      val.clientComments
    ].map((t: any) => (typeof t === 'string' ? t.trim() : ''));

    const filledCount = requiredFields.filter(Boolean).length;
    const prosList = typeof val.pros === 'string'
      ? val.pros.split(',').map((s: string) => s.trim()).filter(Boolean)
      : [];
    const consList = typeof val.cons === 'string'
      ? val.cons.split(',').map((s: string) => s.trim()).filter(Boolean)
      : [];

    const hasInput = filledCount > 0 || prosList.length > 0 || consList.length > 0;
    if (!hasInput) {
      return {
        hasInput: false,
        score: 0,
        level: 'Awaiting Feedback',
        tier: 'Pending',
        rehireSignal: 'Pending',
        summary: 'Start filling in the category feedback, comments, or pros/cons above to preview the AI Trust Indicator that future clients will see for this freelancer.',
        recommendedFundLabel: 'Pending',
        fundingAdvice: `Enter feedback for this ${fmt(baseBudget)} contract to preview how much higher (or safer) a client can confidently fund this freelancer next time.`,
        filledCount: 0,
        prosCount: 0,
        consCount: 0,
        icon: 'bi-shield',
        badgeClass: 'trust-neutral',
        barClass: 'bg-secondary',
        scoreTextClass: 'text-muted'
      };
    }

    const combinedText = `${requiredFields.join(' ')} ${prosList.join(' ')} ${consList.join(' ')}`.toLowerCase();
    const positiveKeywords = ['great', 'excellent', 'good', 'fast', 'on time', 'timely', 'professional', 'clean', 'reliable', 'clear', 'responsive', 'quality', 'recommend', 'helpful', 'proactive', 'strong', 'smooth', 'well'];
    const negativeKeywords = ['late', 'delay', 'delayed', 'missed', 'poor', 'bad', 'slow', 'bug', 'bugs', 'issue', 'unresponsive', 'rude', 'incomplete', 'rework', 'failed', 'disappoint', 'problem'];

    const posHits = positiveKeywords.filter(k => combinedText.includes(k)).length;
    const negHits = negativeKeywords.filter(k => combinedText.includes(k)).length;

    let score = 68 + Math.min(18, posHits * 4) + Math.min(10, prosList.length * 4) - Math.min(36, negHits * 8) - Math.min(18, consList.length * 5);
    score = Math.max(15, Math.min(98, Math.round(score)));

    if (score >= 78) {
      const scaledLimit = Math.round((baseBudget + Math.max(10000, baseBudget * 0.33)) / 5000) * 5000;
      return {
        hasInput: true,
        score,
        level: 'High Trust',
        tier: 'Verified Strong',
        rehireSignal: 'Recommended',
        summary: 'Your feedback reflects strong satisfaction with delivery quality, professionalism, and reliability. AI will highlight this freelancer as highly trustworthy.',
        recommendedFundLabel: `At least ${fmt(scaledLimit)}+`,
        fundingAdvice: `Because you are highly satisfied with this freelancer's work on this ${fmt(baseBudget)} contract, AI suggests you can confidently invest at least ${fmt(scaledLimit)} in your next contract with them.`,
        filledCount,
        prosCount: prosList.length,
        consCount: consList.length,
        icon: 'bi-shield-fill-check',
        badgeClass: 'trust-high',
        barClass: 'bg-success',
        scoreTextClass: 'text-success'
      };
    }

    if (score >= 52) {
      return {
        hasInput: true,
        score,
        level: 'Moderate Trust',
        tier: 'Balanced',
        rehireSignal: 'Conditional',
        summary: 'Your feedback indicates a balanced experience with both strengths and areas to improve. AI will display a moderate trust signal with constructive context.',
        recommendedFundLabel: `Up to ${fmt(baseBudget)}`,
        fundingAdvice: `Safe to fund similar-sized contracts around ${fmt(baseBudget)} using clear milestone phases before scaling to larger budgets.`,
        filledCount,
        prosCount: prosList.length,
        consCount: consList.length,
        icon: 'bi-shield-fill-exclamation',
        badgeClass: 'trust-medium',
        barClass: 'bg-warning',
        scoreTextClass: 'text-warning'
      };
    }

    const cappedLimit = Math.max(5000, Math.round((baseBudget * 0.5) / 1000) * 1000);
    return {
      hasInput: true,
      score,
      level: 'Caution Flagged',
      tier: 'Needs Review',
      rehireSignal: 'Low',
      summary: 'Your feedback highlights notable delivery or communication concerns. AI will surface a caution indicator so future clients review milestones closely.',
      recommendedFundLabel: `Cap ${fmt(cappedLimit)}`,
      fundingAdvice: `Recommend capping initial funding to ${fmt(cappedLimit)} (50% of this ${fmt(baseBudget)} contract) in small, strictly reviewed phases before committing more.`,
      filledCount,
      prosCount: prosList.length,
      consCount: consList.length,
      icon: 'bi-shield-fill-x',
      badgeClass: 'trust-low',
      barClass: 'bg-danger',
      scoreTextClass: 'text-danger'
    };
  }

  analyzeFeedbackTrust(): void {
    this.isAnalyzingTrust = true;
    // Static UI preview — ready to replace with Gen AI feedback sentiment/trust endpoint
    setTimeout(() => {
      this.isAnalyzingTrust = false;
    }, 550);
  }

  submit(): void {
    if (this.feedbackForm.invalid) {
      alert("Please provide an overall rating and fill out all required category ratings and comments.");
      return;
    }

    this.isSubmitting = true;
    const formValue = this.feedbackForm.value;

    const payload = {
      contractId: this.contractId,
      freelancerId: this.freelancerId,
      categories: {
        qualityOfWork: formValue.qualityOfWork,
        requirementsAndDeliverables: formValue.requirementsAndDeliverables,
        communication: formValue.communication,
        timeliness: formValue.timeliness,
        behaviorAndProfessionalism: formValue.behaviorAndProfessionalism
      },
      clientComments: formValue.clientComments,
      pros: formValue.pros ? formValue.pros.split(',').map((p: string) => p.trim()).filter((p: string) => p) : [],
      cons: formValue.cons ? formValue.cons.split(',').map((p: string) => p.trim()).filter((p: string) => p) : []
    };

    this.feedbackService.submitFeedback(payload).subscribe({
      next: (res: any) => {
        if (res.success) {
          alert('Feedback submitted successfully!');
          this.router.navigate(['/manage-contract']);
        }
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert(err.error?.message || 'Failed to submit feedback.');
        this.isSubmitting = false;
      }
    });
  }
}
