import { Component, OnInit } from '@angular/core';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import {
  ReactiveFormsModule,
  FormBuilder,
  FormGroup,
  Validators
} from '@angular/forms';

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
export class CreateContract implements OnInit {

  contractForm!: FormGroup;

  isSubmitting = false;
  isLoading = false;
  isGeneratingDescription = false;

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
    private masterDataService: MasterDataService
  ) { }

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
  // AI DESCRIPTION AUTO-GENERATION (STATIC PREVIEW / READY FOR GEN AI API)
  // =========================================================

  generateDescriptionWithAI(): void {
    const title = (this.contractForm.get('contractTitle')?.value || '').trim();
    const typeVal = this.contractForm.get('contractType')?.value || '';
    const categoryVal = this.contractForm.get('contractCategory')?.value || '';
    const subjectVal = this.contractForm.get('contractSubject')?.value || '';

    if (!title || !typeVal || !subjectVal) {
      this.contractForm.get('contractTitle')?.markAsTouched();
      this.contractForm.get('contractType')?.markAsTouched();
      this.contractForm.get('contractSubject')?.markAsTouched();
      this.toastService.show(
        'Please fill Contract Title, Type, and Subject first to generate a description with AI.',
        'warning'
      );
      return;
    }

    const typeLabel = this.getOptionLabel(this.contractTypeOptions, typeVal);
    const categoryLabel = categoryVal
      ? this.getOptionLabel(this.contractCategoryOptions, categoryVal)
      : '';
    const subjectLabel = this.getOptionLabel(this.contractSubjectOptions, subjectVal);

    this.isGeneratingDescription = true;

    // Static preview generation — ready to replace with Gen AI backend service call
    setTimeout(() => {
      const safeTitle = this.escapeHtml(title);
      const safeType = this.escapeHtml(typeLabel);
      const safeCategory = this.escapeHtml(categoryLabel);
      const safeSubject = this.escapeHtml(subjectLabel);

      const categoryPart = safeCategory ? ` in the <strong>${safeCategory}</strong> domain` : '';
      const generatedHtml = `
        <p>We are looking for a skilled freelancer for <strong>${safeTitle}</strong> (${safeType})${categoryPart}, focusing on <strong>${safeSubject}</strong>.</p>
        <p><strong>Key Objectives &amp; Deliverables:</strong></p>
        <ul>
          <li>Plan, design, and deliver high-quality work aligned with <strong>${safeSubject}</strong> best practices.</li>
          <li>Share regular progress updates and milestone deliverables via the TalentHub Contract Diary.</li>
          <li>Collaborate closely on reviews, feedback iterations, and final handover documentation.</li>
        </ul>
        <p><strong>What We're Looking For:</strong></p>
        <ul>
          <li>Proven experience in ${safeSubject}${safeCategory ? ` and ${safeCategory}` : ''} with a strong portfolio.</li>
          <li>Clear communication, reliable timelines, and commitment to quality delivery.</li>
        </ul>
      `.trim();

      const descControl = this.contractForm.get('contractDescription');
      descControl?.setValue(generatedHtml);
      descControl?.markAsDirty();
      descControl?.markAsTouched();

      this.isGeneratingDescription = false;
      this.toastService.show('Contract description generated with AI!', 'success');
    }, 650);
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
