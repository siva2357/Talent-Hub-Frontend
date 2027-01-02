import {
  Component,
  EventEmitter,
  Input,
  Output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Badge } from '../../../ui/components/badge/badge';
import { Button } from '../../../ui/components/button/button';
import { MeetCardData } from '../../../../core/models/meet.model';
export type { MeetCardData };

@Component({
  selector: 'app-meet-card',
  standalone: true,
  imports: [CommonModule, Button, Badge],
  templateUrl: './meet-card.html',
  styleUrl: './meet-card.css'
})
export class MeetCard {

  @Input()
  interview!: MeetCardData;

  @Input()
  personLabel = 'Interview with';

  @Input()
  showAiAnalysis = false;

  @Output()
  join = new EventEmitter<MeetCardData>();

  @Output()
  viewAnalysis = new EventEmitter<MeetCardData>();

  @Output()
  watchRecording = new EventEmitter<MeetCardData>();

  get statusVariant(): 'success' | 'primary' | 'info' | 'danger' | 'warning' | 'secondary' {
    switch (this.interview?.interview?.status?.toLowerCase()) {
      case 'completed':
        return 'success';
      case 'live':
        return 'danger';
      case 'upcoming':
        return 'primary';
      case 'scheduled':
        return 'info';
      case 'cancelled':
        return 'danger';
      case 'pending':
        return 'warning';
      default:
        return 'secondary';
    }
  }

  get meetingTypeLabel(): string {
    return this.interview?.meetingType || this.interview?.interview?.meetingType || 'Interview';
  }

  get meetingTypeVariant(): 'primary' | 'purple' | 'info' {
    const t = this.meetingTypeLabel.toLowerCase();
    if (t === 'daily scrum') return 'info';
    if (t === 'final kickoff') return 'purple';
    return 'primary';
  }

  get sessionId(): string {
    return this.interview?.sessionId || this.interview?.interview?.sessionId || '';
  }

  get recordingUrl(): string {
    return this.interview?.recordingUrl || this.interview?.interview?.recordingUrl || '';
  }

  get hasRecording(): boolean {
    return !!this.recordingUrl;
  }

  get isCompleted(): boolean {
    return this.interview?.interview?.status?.toLowerCase() === 'completed';
  }

  /*
   * =========================================
   * DATE
   * =========================================
   */

  get formattedDate(): string {
    const date = this.interview?.interview?.date;
    if (!date) {
      return 'N/A';
    }
    return new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  /*
   * =========================================
   * TIME
   * =========================================
   */

  get formattedTime(): string {
    if (this.interview?.interview?.time) {
      return this.interview.interview.time;
    }
    const date = this.interview?.interview?.date;
    if (!date) {
      return 'N/A';
    }
    return new Date(date).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  /*
   * =========================================
   * INITIALS
   * =========================================
   */

  getInitials(name: string): string {
    if (!name) {
      return '';
    }
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('');
  }

  /*
   * =========================================
   * JOIN MEETING
   * =========================================
   */

  onJoin(): void {
    this.join.emit(this.interview);
  }

  onViewAnalysis(): void {
    this.viewAnalysis.emit(this.interview);
  }

  onWatchRecording(): void {
    this.watchRecording.emit(this.interview);
  }

}