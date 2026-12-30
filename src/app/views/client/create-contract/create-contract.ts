import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators
} from '@angular/forms';
import { Subscription } from 'rxjs';

import { ContractService } from '../../../core/services/contract.service';
import { CreateContractDto } from '../../../core/dtos/contract.dto';

import {
  InputField,
  InputOption
} from '../../../library/ui/components/input-field/input-field';

import { Button } from '../../../library/ui/components/button/button';
import { RichTextEditor } from '../../../library/shared/components/rich-text-editor/rich-text-editor';

import { ToastService } from '../../../core/services/ui/toast.service';
import { ValidationPatterns } from '../../../core/helpers/validation-pattern';
import { MasterDataService } from '../../../core/services/master-data.service';
import { AiIntelligenceService } from '../../../core/services/ai-intelligence.service';
import {
  ContractFollowUpQuestion,
  ContractGeneratorMode,
  ContractQuestionAnswer,
  ContractQuestionInputType,
  ContractQuestionsRequest
} from '../../../core/models/ai-intelligence.model';

@Component({
  selector: 'app-create-contract',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    InputField,
    Button,
    RichTextEditor
  ],
  templateUrl: './create-contract.html',
  styleUrl: './create-contract.css'
})
export class CreateContract implements OnInit, OnDestroy {

  contractForm!: FormGroup;

  isSubmitting = false;
  isLoading = false;

  // =========================================================
  // AI CONTRACT GENERATOR STATE (ACTIVATED ONLY ON "USE AI")
  // =========================================================

  isAiPanelOpen = false;
  aiMode: ContractGeneratorMode | null = null;
  isLoadingQuestions = false;
  isGeneratingDescription = false;
  aiError: string | null = null;
  aiQuestions: ContractFollowUpQuestion[] = [];
  aiContextSnapshot: ContractQuestionsRequest | null = null;
  lastAiGeneratedMode: ContractGeneratorMode | null = null;

  selectedSingleAnswers: Record<string, string> = {};
  selectedMultiAnswers: Record<string, string[]> = {};
  customAnswers: Record<string, string> = {};

  private aiRequestSub: Subscription | null = null;

  editContractId: string | null = null;
  cachedContractData: any = null;

  // =========================================================
  // MASTER DATA OPTIONS
  // =========================================================

  contractTypeOptions: InputOption[] = [];
  contractCategoryOptions: InputOption[] = [];
  contractSubjectOptions: InputOption[] = [];
  contractStatusOptions: InputOption[] = [];

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private contractService: ContractService,
    private toastService: ToastService,
    private masterDataService: MasterDataService,
    private aiIntelligenceService: AiIntelligenceService
  ) { }

  ngOnDestroy(): void {
    this.aiRequestSub?.unsubscribe();
  }

  // =========================================================
  // INITIALIZATION
  // =========================================================

  ngOnInit(): void {
    this.initForm();
    this.loadContractMasterData();

    // Support query param (?id=...)
    this.route.queryParams.subscribe(params => {
      if (params['id']) {
        this.editContractId = params['id'];
        this.loadContractData(params['id']);
      }
    });

    // Support route param (/create-contract/:id)
    this.route.paramMap?.subscribe(params => {
      const id = params.get('id');
      if (id && id !== this.editContractId) {
        this.editContractId = id;
        this.loadContractData(id);
      }
    });
  }

  // =========================================================
  // LOAD MASTER DATA
  // =========================================================

  loadContractMasterData(): void {
    this.masterDataService.getAllMasterData().subscribe({
      next: (response) => {
        const masterData = response?.data;
        if (!masterData) {
          console.error('Master data response is empty.');
          this.toastService.show('Master data could not be loaded.', 'error');
          return;
        }

        this.contractTypeOptions = this.mapMasterDataOptions(masterData.ContractTypes);
        this.contractCategoryOptions = this.mapMasterDataOptions(masterData.ContractCategories);
        this.contractSubjectOptions = this.mapMasterDataOptions(masterData.ContractSubjects);
        this.contractStatusOptions = this.mapMasterDataOptions(masterData.ContractStatus);

        // If contract data was already loaded, re-apply values so select options match
        if (this.cachedContractData) {
          this.patchFormWithContract(this.cachedContractData);
        }
      },
      error: (error) => {
        console.error('Failed to load contract master data:', error);
        this.toastService.show('Failed to load contract master data.', 'error');
      }
    });
  }

  // =========================================================
  // MAP MASTER DATA TO INPUT OPTIONS
  // =========================================================

  private mapMasterDataOptions(options: any[] = []): InputOption[] {
    return options.map(option => ({
      label: option.value,
      value: option.key
    }));
  }

  // =========================================================
  // LOAD CONTRACT FOR EDIT
  // =========================================================

  loadContractData(id: string): void {
    this.isLoading = true;

    this.contractService.getClientContractById(id).subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res.success && res.contract) {
          this.cachedContractData = res.contract;
          this.patchFormWithContract(res.contract);
        }
      },
      error: (error) => {
        this.isLoading = false;
        console.error('Error fetching contract:', error);
        this.toastService.show('Failed to load contract data.', 'error');
      }
    });
  }

  // =========================================================
  // PATCH FORM DATA SAFELY
  // =========================================================

  patchFormWithContract(c: any): void {
    if (!c || !this.contractForm) return;

    this.contractForm.patchValue({
      contractTitle: c.contractTitle || '',
      contractType: c.contractType || '',
      contractCategory: c.contractCategory || '',
      contractSubject: c.contractSubject || '',
      contractDescription: c.contractDescription || '',
      contractStartDate: this.formatDateForInput(c.contractStartDate),
      contractEndDate: this.formatDateForInput(c.contractEndDate),
      status: c.status || 'draft',
      estimatedBudget: c.estimatedBudget ?? null,
      currency: c.currency || 'INR'
    });
  }

  // Helper to extract YYYY-MM-DD cleanly without timezone shift
  formatDateForInput(d: any): string {
    if (!d) return '';
    if (typeof d === 'string' && d.length >= 10 && d.includes('-')) {
      return d.substring(0, 10);
    }
    const dateObj = new Date(d);
    if (isNaN(dateObj.getTime())) return '';
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // =========================================================
  // INITIALIZE FORM
  // =========================================================

  initForm(): void {
    this.contractForm = this.fb.group({
      contractTitle: [
        '',
        [
          Validators.required,
          Validators.minLength(5),
          Validators.pattern(ValidationPatterns.textNumberSpecialChar)
        ]
      ],
      contractType: ['', Validators.required],
      contractCategory: [''],
      contractSubject: ['', Validators.required],
      contractDescription: ['', Validators.required],
      contractStartDate: ['', Validators.required],
      contractEndDate: ['', Validators.required],
      status: ['draft'],
      estimatedBudget: [
        null,
        [
          Validators.required,
          Validators.min(30000),
          Validators.max(75000),
          Validators.pattern(/^[0-9]+$/)
        ]
      ],
      currency: ['INR', Validators.required]
    });
  }

  // =========================================================
  // CONTRACT DURATION
  // =========================================================

  get durationDetails(): {
    totalDays: number;
    workingDays: number;
    weeks: number;
    approxMonths: number;
  } {
    const start = this.contractForm.get('contractStartDate')?.value;
    const end = this.contractForm.get('contractEndDate')?.value;

    if (!start || !end) {
      return { totalDays: 0, workingDays: 0, weeks: 0, approxMonths: 0 };
    }

    const startDate = new Date(start);
    const endDate = new Date(end);

    if (endDate < startDate) {
      return { totalDays: 0, workingDays: 0, weeks: 0, approxMonths: 0 };
    }

    const timeDiff = endDate.getTime() - startDate.getTime();
    const totalDays = Math.ceil(timeDiff / (1000 * 3600 * 24)) + 1;

    let workingDays = 0;
    for (
      let d = new Date(startDate);
      d <= endDate;
      d.setDate(d.getDate() + 1)
    ) {
      if (d.getDay() !== 0 && d.getDay() !== 6) {
        workingDays++;
      }
    }

    const weeks = Math.ceil(totalDays / 7);
    const approxMonths = Math.round((totalDays / 30) * 10) / 10;

    return {
      totalDays,
      workingDays,
      weeks,
      approxMonths
    };
  }

  // =========================================================
  // AI CONTRACT GENERATOR (GUIDED HITL + 1-CLICK AUTO)
  // =========================================================

  get isAiBusy(): boolean {
    return this.isLoadingQuestions || this.isGeneratingDescription;
  }

  get answeredQuestionsCount(): number {
    return this.aiQuestions.filter(q => this.getQuestionAnswer(q) !== null).length;
  }

  get isAiContextOutdated(): boolean {
    if (!this.aiContextSnapshot) return false;
    const current = this.readCurrentAiContext();
    return (
      current.contract_title !== this.aiContextSnapshot.contract_title ||
      current.contract_type !== this.aiContextSnapshot.contract_type ||
      current.contract_category !== this.aiContextSnapshot.contract_category ||
      current.contract_subject !== this.aiContextSnapshot.contract_subject
    );
  }

  openAiAssistant(): void {
    if (this.isAiPanelOpen && !this.isAiBusy) {
      this.closeAiAssistant();
      return;
    }

    const context = this.validateAndBuildAiContext();
    if (!context) return;

    const contextChanged =
      !this.aiContextSnapshot ||
      this.aiContextSnapshot.contract_title !== context.contract_title ||
      this.aiContextSnapshot.contract_type !== context.contract_type ||
      this.aiContextSnapshot.contract_category !== context.contract_category ||
      this.aiContextSnapshot.contract_subject !== context.contract_subject;

    if (contextChanged) {
      this.resetAiWorkflowState();
    }

    this.aiContextSnapshot = context;
    this.aiError = null;
    this.isAiPanelOpen = true;
  }

  closeAiAssistant(): void {
    this.aiRequestSub?.unsubscribe();
    this.aiRequestSub = null;
    this.isLoadingQuestions = false;
    this.isGeneratingDescription = false;
    this.aiError = null;
    this.isAiPanelOpen = false;
  }

  backToAiModeSelector(): void {
    if (this.isAiBusy) return;
    this.aiMode = null;
    this.aiError = null;
  }

  startGuidedMode(): void {
    const context = this.validateAndBuildAiContext();
    if (!context) return;

    this.aiRequestSub?.unsubscribe();
    this.aiContextSnapshot = context;
    this.aiMode = 'guided';
    this.aiError = null;
    this.aiQuestions = [];
    this.clearAnswerSelections();
    this.isLoadingQuestions = true;

    this.aiRequestSub = this.aiIntelligenceService
      .getContractFollowUpQuestions(context)
      .subscribe({
        next: (response) => {
          this.isLoadingQuestions = false;
          this.aiQuestions = response?.data?.questions || [];

          if (!this.aiQuestions.length) {
            this.toastService.show(
              'No follow-up questions were needed. You can generate the description now.',
              'info'
            );
          }
        },
        error: (err) => {
          this.isLoadingQuestions = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  generateAutoDescription(): void {
    const context = this.validateAndBuildAiContext();
    if (!context) return;

    this.aiRequestSub?.unsubscribe();
    this.aiContextSnapshot = context;
    this.aiMode = 'auto';
    this.aiError = null;
    this.isGeneratingDescription = true;

    this.aiRequestSub = this.aiIntelligenceService
      .generateContractDescription({
        ...context,
        mode: 'auto'
      })
      .subscribe({
        next: (response) => {
          this.isGeneratingDescription = false;
          this.applyGeneratedDescription(response?.data?.description || '', 'auto');
        },
        error: (err) => {
          this.isGeneratingDescription = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  generateGuidedDescription(): void {
    const context = this.validateAndBuildAiContext();
    if (!context) return;

    const missingRequired = this.aiQuestions.filter(
      q => q.required && this.getQuestionAnswer(q) === null
    );
    if (missingRequired.length > 0) {
      this.toastService.show(
        'Please answer all required follow-up questions before generating.',
        'warning'
      );
      return;
    }

    const answers: ContractQuestionAnswer[] = [];
    for (const q of this.aiQuestions) {
      const answer = this.getQuestionAnswer(q);
      if (answer !== null) {
        answers.push({
          question_id: q.id,
          question: q.question,
          answer
        });
      }
    }

    this.aiRequestSub?.unsubscribe();
    this.aiContextSnapshot = context;
    this.aiError = null;
    this.isGeneratingDescription = true;

    this.aiRequestSub = this.aiIntelligenceService
      .generateContractDescription({
        ...context,
        mode: 'guided',
        answers
      })
      .subscribe({
        next: (response) => {
          this.isGeneratingDescription = false;
          this.applyGeneratedDescription(response?.data?.description || '', 'guided');
        },
        error: (err) => {
          this.isGeneratingDescription = false;
          const serviceErr = this.aiIntelligenceService.extractError(err);
          this.aiError = serviceErr.message;
          this.toastService.show(serviceErr.message, 'error');
        }
      });
  }

  resolveInputType(question: ContractFollowUpQuestion): ContractQuestionInputType {
    if (question.input_type === 'multi_select' && question.options?.length) {
      return 'multi_select';
    }
    if (question.input_type === 'text' || !question.options?.length) {
      return 'text';
    }
    return 'single_select';
  }

  selectSingleOption(question: ContractFollowUpQuestion, option: string): void {
    if (this.isGeneratingDescription) return;
    if (this.selectedSingleAnswers[question.id] === option && !question.required) {
      delete this.selectedSingleAnswers[question.id];
    } else {
      this.selectedSingleAnswers[question.id] = option;
      this.customAnswers[question.id] = '';
    }
  }

  toggleMultiOption(questionId: string, option: string): void {
    if (this.isGeneratingDescription) return;
    const current = this.selectedMultiAnswers[questionId] || [];
    const exists = current.includes(option);
    this.selectedMultiAnswers[questionId] = exists
      ? current.filter(item => item !== option)
      : [...current, option];
  }

  isMultiOptionSelected(questionId: string, option: string): boolean {
    return (this.selectedMultiAnswers[questionId] || []).includes(option);
  }

  onCustomAnswerInput(question: ContractFollowUpQuestion, value: string): void {
    this.customAnswers[question.id] = value;
    if (this.resolveInputType(question) === 'single_select' && value.trim().length > 0) {
      delete this.selectedSingleAnswers[question.id];
    }
  }

  isQuestionAnswered(question: ContractFollowUpQuestion): boolean {
    return this.getQuestionAnswer(question) !== null;
  }

  private getQuestionAnswer(question: ContractFollowUpQuestion): string | string[] | null {
    const inputType = this.resolveInputType(question);
    const customText = (this.customAnswers[question.id] || '').trim();

    if (inputType === 'multi_select') {
      const selected = [...(this.selectedMultiAnswers[question.id] || [])];
      if (customText && !selected.includes(customText)) {
        selected.push(customText);
      }
      return selected.length > 0 ? selected : null;
    }

    if (inputType === 'single_select') {
      if (customText) return customText;
      const selected = (this.selectedSingleAnswers[question.id] || '').trim();
      return selected ? selected : null;
    }

    return customText || null;
  }

  private applyGeneratedDescription(description: string, mode: ContractGeneratorMode): void {
    const cleanDescription = description.trim();
    if (!cleanDescription) {
      this.toastService.show(
        'AI returned an empty description. Please try again.',
        'warning'
      );
      return;
    }

    this.contractForm.patchValue({
      contractDescription: cleanDescription
    });
    const descControl = this.contractForm.get('contractDescription');
    descControl?.markAsDirty();
    descControl?.markAsTouched();

    this.lastAiGeneratedMode = mode;
    this.isAiPanelOpen = false;
    this.toastService.show(
      mode === 'guided'
        ? 'Guided contract description generated with AI! You can edit it freely below.'
        : 'Contract description generated with AI! You can edit it freely below.',
      'success'
    );
  }

  private readCurrentAiContext(): ContractQuestionsRequest {
    const title = (this.contractForm.get('contractTitle')?.value || '').trim();
    const typeVal = this.contractForm.get('contractType')?.value || '';
    const categoryVal = this.contractForm.get('contractCategory')?.value || '';
    const subjectVal = this.contractForm.get('contractSubject')?.value || '';

    return {
      contract_title: title,
      contract_type: typeVal ? this.getOptionLabel(this.contractTypeOptions, typeVal) : '',
      contract_category: categoryVal
        ? this.getOptionLabel(this.contractCategoryOptions, categoryVal)
        : (this.contractCategoryOptions.length === 0 ? 'General' : ''),
      contract_subject: subjectVal ? this.getOptionLabel(this.contractSubjectOptions, subjectVal) : ''
    };
  }

  private validateAndBuildAiContext(): ContractQuestionsRequest | null {
    const title = (this.contractForm.get('contractTitle')?.value || '').trim();
    const typeVal = this.contractForm.get('contractType')?.value || '';
    const categoryVal = this.contractForm.get('contractCategory')?.value || '';
    const subjectVal = this.contractForm.get('contractSubject')?.value || '';

    const needsCategory = this.contractCategoryOptions.length > 0 && !categoryVal;

    if (!title || !typeVal || needsCategory || !subjectVal) {
      if (!title) this.contractForm.get('contractTitle')?.markAsTouched();
      if (!typeVal) this.contractForm.get('contractType')?.markAsTouched();
      if (needsCategory) this.contractForm.get('contractCategory')?.markAsTouched();
      if (!subjectVal) this.contractForm.get('contractSubject')?.markAsTouched();

      this.toastService.show(
        'Please fill Contract Title, Type, Category, and Subject first to use AI.',
        'warning'
      );
      return null;
    }

    return this.readCurrentAiContext();
  }

  private resetAiWorkflowState(): void {
    this.aiMode = null;
    this.aiError = null;
    this.aiQuestions = [];
    this.clearAnswerSelections();
  }

  private clearAnswerSelections(): void {
    this.selectedSingleAnswers = {};
    this.selectedMultiAnswers = {};
    this.customAnswers = {};
  }

  private getOptionLabel(options: InputOption[], value: string): string {
    return options.find(opt => opt.value === value)?.label || value;
  }

  // =========================================================
  // SUBMIT CONTRACT
  // =========================================================

  submitContract(): void {
    if (this.contractForm.invalid) {
      this.contractForm.markAllAsTouched();
      this.toastService.show(
        'Please complete all required fields correctly.',
        'warning'
      );
      return;
    }

    this.isSubmitting = true;

    const payload: any = {
      ...this.contractForm.value
    };

    // Convert dates to ISO format
    if (payload.contractStartDate) {
      payload.contractStartDate = new Date(payload.contractStartDate).toISOString();
    }
    if (payload.contractEndDate) {
      payload.contractEndDate = new Date(payload.contractEndDate).toISOString();
    }

    // UPDATE CONTRACT
    if (this.editContractId) {
      this.contractService.updateContract(this.editContractId, payload).subscribe({
        next: () => {
          this.isSubmitting = false;
          this.toastService.show('Contract updated successfully!', 'success');
          this.router.navigate(['/manage-contract']);
        },
        error: (error) => {
          this.isSubmitting = false;
          console.error('Error updating contract:', error);
          this.toastService.show(
            error.error?.message || 'Failed to update contract',
            'error'
          );
        }
      });
      return;
    }

    // CREATE CONTRACT
    this.contractService.createContract(payload as CreateContractDto).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.toastService.show('Contract created successfully!', 'success');
        this.router.navigate(['/manage-contract']);
      },
      error: (error) => {
        this.isSubmitting = false;
        console.error('Error creating contract:', error);
        this.toastService.show(
          error.error?.message || 'Failed to create contract',
          'error'
        );
      }
    });
  }
}