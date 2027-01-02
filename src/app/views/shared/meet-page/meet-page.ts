import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ApplicationService } from '../../../core/services/application.service';
import { TokenService } from '../../../core/services/token.service';
import { MeetCard } from '../../../library/shared/components/meet-card/meet-card';
import { MeetCardData } from '../../../core/models/meet.model';

@Component({
  selector: 'app-meet-page',
  standalone: true,
  imports: [CommonModule, MeetCard],
  templateUrl: './meet-page.html',
  styleUrl: './meet-page.css'
})
export class MeetPage implements OnInit {
  activeTab: 'contract' | 'interview' = 'contract';
  interviews: any[] = [];
  isLoading = true;
  isClient = false;

  // Static contract-progress sync meetings preview (ready to populate from contract meetings API)
  readonly sampleContractMeetings: MeetCardData[] = [
    {
      _id: 'contract-sync-1',
      contractTitle: 'Full-Stack TalentHub Web Application',
      interview: {
        title: 'Phase 2 Milestone Review & Sprint Sync',
        description: 'Live walkthrough of responsive analytics cards, invoice export flow, and Phase 3 AI integration readiness.',
        date: new Date().toISOString(),
        time: '04:00 PM',
        link: 'https://meet.google.com',
        status: 'completed'
      },
      otherUser: {
        name: 'Aarav Mehta',
        email: 'aarav.mehta@example.com'
      },
      applicationStatus: 'hired'
    },
    {
      _id: 'contract-sync-2',
      contractTitle: 'E-Commerce Mobile App UI Redesign',
      interview: {
        title: 'Phase 1 Design Kickoff & Deliverable Alignment',
        description: 'Reviewing component wireframes, responsive breakpoints, and weekly contract diary submission schedule.',
        date: new Date(Date.now() + 86400000 * 2).toISOString(),
        time: '11:30 AM',
        link: 'https://meet.google.com',
        status: 'upcoming'
      },
      otherUser: {
        name: 'Priya Sharma',
        email: 'priya.sharma@example.com'
      },
      applicationStatus: 'hired'
    }
  ];

  constructor(
    private applicationService: ApplicationService,
    private tokenService: TokenService,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.isClient = this.tokenService.getRole()?.toLowerCase() === 'client';

    this.applicationService.getInterviews().subscribe({
      next: (res) => {
        this.isLoading = false;
        if (res.success) {
          this.interviews = res.interviews || [];
        }
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Error fetching interviews', err);
      }
    });
  }

  get contractMeetings(): MeetCardData[] {
    const apiContractMeetings = this.interviews.filter((m: any) =>
      m?.meetingType === 'contract' || m?.category === 'contract'
    );
    return apiContractMeetings.length > 0 ? apiContractMeetings : this.sampleContractMeetings;
  }

  get interviewMeetings(): MeetCardData[] {
    return this.interviews.filter((m: any) =>
      m?.meetingType !== 'contract' && m?.category !== 'contract'
    );
  }

  get displayedMeetings(): MeetCardData[] {
    return this.activeTab === 'contract' ? this.contractMeetings : this.interviewMeetings;
  }

  setTab(tab: 'contract' | 'interview'): void {
    this.activeTab = tab;
  }

  isUpcoming(interviewDate: string): boolean {
    return new Date(interviewDate) > new Date();
  }

  formatDate(dateString: string): { day: string, month: string, time: string } {
    const d = new Date(dateString);
    return {
      day: d.getDate().toString(),
      month: d.toLocaleString('default', { month: 'short' }),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  }

  onJoin(meeting: MeetCardData): void {
    this.router.navigate(['/meeting-page', meeting._id || 'room'], {
      queryParams: {
        mode: this.activeTab,
        title: meeting.contractTitle || '',
        meetingTitle: meeting.interview?.title || '',
        participant: meeting.otherUser?.name || '',
        date: meeting.interview?.date || '',
        time: meeting.interview?.time || ''
      },
      state: { meeting }
    });
  }

  onViewAnalysis(meeting: MeetCardData): void {
    const mode = this.activeTab === 'contract' ? 'contract-progress' : 'interview';
    this.router.navigate(['/meeting-analysis-report', meeting._id || 'preview'], {
      queryParams: {
        mode,
        title: meeting.contractTitle || '',
        participant: meeting.otherUser?.name || ''
      }
    });
  }
}
