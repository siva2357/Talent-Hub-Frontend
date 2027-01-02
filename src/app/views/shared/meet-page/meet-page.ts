import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MeetingService } from '../../../core/services/meeting.service';
import { TokenService } from '../../../core/services/token.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import { MeetCard } from '../../../library/shared/components/meet-card/meet-card';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { InputField, InputOption } from '../../../library/ui/components/input-field/input-field';
import {
  ClientContractParticipant,
  MeetCardData,
  MeetingType
} from '../../../core/models/meet.model';

@Component({
  selector: 'app-meet-page',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MeetCard, Button, Badge, InputField],
  templateUrl: './meet-page.html',
  styleUrl: './meet-page.css'
})
export class MeetPage implements OnInit {
  activeTab: 'contract' | 'interview' = 'contract';
  meetings: MeetCardData[] = [];
  isLoading = true;
  isClient = false;

  // Schedule Meeting Modal (Client only — Angular Reactive Form)
  showScheduleModal = false;
  isLoadingContracts = false;
  isCreatingMeeting = false;
  clientContractOptions: ClientContractParticipant[] = [];
  participantSelectOptions: InputOption[] = [];

  readonly meetingTypeOptions: { value: MeetingType; icon: string; hint: string }[] = [
    { value: 'Interview', icon: 'bi-person-video2', hint: 'Candidate screening & Q&A' },
    { value: 'Daily Scrum', icon: 'bi-kanban', hint: 'Daily progress & blocker sync' },
    { value: 'Final Kickoff', icon: 'bi-rocket-takeoff', hint: 'Milestone scope & final kickoff' }
  ];

  meetingForm: FormGroup;

  // Recording & AI Summary Preview Modal (Shared by Client & Freelancer)
  selectedRecordingMeeting: MeetCardData | null = null;

  constructor(
    private fb: FormBuilder,
    private meetingService: MeetingService,
    private tokenService: TokenService,
    private toastService: ToastService,
    private route: ActivatedRoute,
    private router: Router
  ) {
    this.meetingForm = this.buildMeetingForm('Daily Scrum');
  }

  private getTodayDateString(): string {
    return new Date().toISOString().split('T')[0];
  }

  private buildMeetingForm(defaultType: MeetingType): FormGroup {
    return this.fb.group({
      meetingType: [defaultType, Validators.required],
      participantKey: ['', Validators.required],
      title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(120)]],
      description: ['', [Validators.maxLength(500)]],
      date: [this.getTodayDateString(), Validators.required],
      time: ['11:00', Validators.required]
    });
  }

  get selectedMeetingType(): MeetingType {
    return (this.meetingForm.get('meetingType')?.value as MeetingType) || 'Daily Scrum';
  }

  get titlePlaceholder(): string {
    if (this.selectedMeetingType === 'Daily Scrum') {
      return 'e.g. Sprint 2 Daily Scrum & Blocker Review';
    }
    if (this.selectedMeetingType === 'Final Kickoff') {
      return 'e.g. Final Kickoff & Milestone Sign-Off';
    }
    return 'e.g. Technical & Architecture Interview';
  }

  setMeetingType(type: MeetingType): void {
    this.meetingForm.get('meetingType')?.setValue(type);
    this.meetingForm.get('meetingType')?.markAsTouched();
  }

  isFieldInvalid(controlName: string): boolean {
    const ctrl = this.meetingForm.get(controlName);
    return !!(ctrl && ctrl.invalid && (ctrl.touched || ctrl.dirty));
  }

  getFieldError(controlName: string): string {
    const ctrl = this.meetingForm.get(controlName);
    if (!ctrl || !ctrl.errors || !(ctrl.touched || ctrl.dirty)) return '';
    if (ctrl.errors['required']) {
      switch (controlName) {
        case 'participantKey': return 'Please select a contract and freelancer.';
        case 'title': return 'Meeting title is required.';
        case 'date': return 'Please choose a meeting date.';
        case 'time': return 'Please choose a meeting time.';
        default: return 'This field is required.';
      }
    }
    if (ctrl.errors['minlength']) return 'Title must be at least 3 characters.';
    if (ctrl.errors['maxlength']) return 'Input exceeds maximum allowed length.';
    return 'Invalid value.';
  }

  ngOnInit(): void {
    this.isClient = this.tokenService.getRole()?.toLowerCase() === 'client';
    const tabParam = this.route.snapshot.queryParamMap.get('tab');
    if (tabParam === 'interview' || tabParam === 'contract') {
      this.activeTab = tabParam;
    }
    this.loadMeetings();
  }

  loadMeetings(): void {
    this.isLoading = true;
    this.meetingService.getMyMeetings().subscribe({
      next: (res) => {
        this.isLoading = false;
        this.meetings = res.success && Array.isArray(res.meetings) ? res.meetings : [];
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Error fetching meetings:', err);
        this.toastService.show(err.error?.message || 'Failed to load meetings', 'error');
      }
    });
  }

  get contractMeetings(): MeetCardData[] {
    return this.meetings.filter(
      (m) => m.meetingType === 'Daily Scrum' || m.meetingType === 'Final Kickoff' || m.category === 'contract'
    );
  }

  get interviewMeetings(): MeetCardData[] {
    return this.meetings.filter(
      (m) => m.meetingType === 'Interview' || (!m.meetingType && m.category !== 'contract')
    );
  }

  get displayedMeetings(): MeetCardData[] {
    return this.activeTab === 'contract' ? this.contractMeetings : this.interviewMeetings;
  }

  setTab(tab: 'contract' | 'interview'): void {
    this.activeTab = tab;
  }

  openScheduleModal(): void {
    const defaultType: MeetingType = this.activeTab === 'interview' ? 'Interview' : 'Daily Scrum';
    this.meetingForm = this.buildMeetingForm(defaultType);
    this.showScheduleModal = true;
    this.participantSelectOptions = [];

    this.isLoadingContracts = true;
    this.meetingService.getClientContractsForMeeting().subscribe({
      next: (res) => {
        this.isLoadingContracts = false;
        this.clientContractOptions = res.success && Array.isArray(res.items) ? res.items : [];
        this.participantSelectOptions = this.clientContractOptions.map((item) => ({
          value: this.getParticipantKey(item),
          label: `${item.contractTitle} — ${item.freelancerName}${item.source ? ` (${item.source})` : ''}`
        }));

        if (this.clientContractOptions.length > 0) {
          this.meetingForm.patchValue({
            participantKey: this.getParticipantKey(this.clientContractOptions[0])
          });
        }
      },
      error: (err) => {
        this.isLoadingContracts = false;
        console.error('Failed to fetch client contracts:', err);
        this.toastService.show(err.error?.message || 'Could not load contract participants', 'error');
      }
    });
  }

  closeScheduleModal(): void {
    if (this.isCreatingMeeting) return;
    this.showScheduleModal = false;
  }

  getParticipantKey(item: ClientContractParticipant): string {
    return `${item.contractId}_${item.freelancerId}`;
  }

  submitScheduleMeeting(): void {
    this.meetingForm.markAllAsTouched();
    if (this.meetingForm.invalid) {
      this.toastService.show('Please fill in all required meeting details.', 'warning');
      return;
    }

    const formVal = this.meetingForm.value;
    const selected = this.clientContractOptions.find(
      (item) => this.getParticipantKey(item) === formVal.participantKey
    );

    if (!selected) {
      this.toastService.show('Please select a contract & freelancer participant.', 'warning');
      return;
    }

    const chosenType = formVal.meetingType as MeetingType;

    this.isCreatingMeeting = true;
    this.meetingService
      .createMeeting({
        contractId: selected.contractId,
        freelancerId: selected.freelancerId,
        applicationId: selected.applicationId || undefined,
        meetingType: chosenType,
        title: String(formVal.title || '').trim(),
        description: String(formVal.description || '').trim(),
        date: formVal.date,
        time: formVal.time
      })
      .subscribe({
        next: (res) => {
          this.isCreatingMeeting = false;
          if (res.success && res.meeting) {
            this.toastService.show(
              `Scheduled ${chosenType} (${res.meeting.sessionId})`,
              'success'
            );
            this.showScheduleModal = false;
            this.activeTab = chosenType === 'Interview' ? 'interview' : 'contract';
            this.loadMeetings();
          } else {
            this.toastService.show(res.message || 'Could not create meeting', 'error');
          }
        },
        error: (err) => {
          this.isCreatingMeeting = false;
          this.toastService.show(err.error?.message || 'Failed to schedule meeting', 'error');
        }
      });
  }

  onJoin(meeting: MeetCardData): void {
    const routeSessionId = meeting.sessionId || meeting.interview?.sessionId || meeting._id || 'room';
    const mode = meeting.meetingType === 'Interview' || meeting.category === 'interview' ? 'interview' : 'contract';
    this.router.navigate(['/meeting-page', routeSessionId], {
      queryParams: {
        mode,
        meetingType: meeting.meetingType || meeting.interview?.meetingType || 'Interview',
        title: meeting.contractTitle || '',
        meetingTitle: meeting.interview?.title || '',
        participant: meeting.otherUser?.name || '',
        date: meeting.interview?.date || '',
        time: meeting.interview?.time || ''
      },
      state: { meeting }
    });
  }

  onWatchRecording(meeting: MeetCardData): void {
    this.selectedRecordingMeeting = meeting;
  }

  closeRecordingModal(): void {
    this.selectedRecordingMeeting = null;
  }

  copyRecordingUrl(url?: string): void {
    if (!url || !navigator?.clipboard) return;
    navigator.clipboard.writeText(url).then(() => {
      this.toastService.show('Recording URL copied to clipboard', 'success', 2000);
    });
  }

  formatDuration(seconds?: number): string {
    const total = Number(seconds) || 0;
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  onViewAnalysis(meeting: MeetCardData): void {
    const sessionId = meeting.sessionId || meeting.interview?.sessionId || meeting._id || 'preview';
    const mode = this.activeTab === 'contract' ? 'contract-progress' : 'interview';
    this.router.navigate(['/meeting-analysis-report', sessionId], {
      queryParams: {
        mode,
        title: meeting.contractTitle || '',
        participant: meeting.otherUser?.name || ''
      }
    });
  }
}
