import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MeetCardData } from '../../../core/models/meet.model';

@Component({
  selector: 'app-meeting-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './meeting-page.html',
  styleUrl: './meeting-page.css'
})
export class MeetingPage implements OnInit {
  meetingId = '';
  meetingMode: 'contract' | 'interview' = 'contract';
  contractTitle = '';
  meetingTitle = '';
  participantName = '';
  meetingDate = '';
  meetingTime = '';
  meetingData: MeetCardData | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router
  ) {
    const navState = this.router.getCurrentNavigation()?.extras?.state as
      | { meeting?: MeetCardData }
      | undefined;
    if (navState?.meeting) {
      this.meetingData = navState.meeting;
    }
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      this.meetingId = params.get('id') || '';
    });

    this.route.queryParamMap.subscribe((query) => {
      const modeParam = query.get('mode');
      this.meetingMode = modeParam === 'interview' ? 'interview' : 'contract';
      this.contractTitle = query.get('title') || this.meetingData?.contractTitle || '';
      this.meetingTitle = query.get('meetingTitle') || this.meetingData?.interview?.title || '';
      this.participantName = query.get('participant') || this.meetingData?.otherUser?.name || '';
      this.meetingDate = query.get('date') || this.meetingData?.interview?.date || '';
      this.meetingTime = query.get('time') || this.meetingData?.interview?.time || '';
    });
  }

  endMeeting(): void {
    this.router.navigate(['/meet-page']);
  }
}
