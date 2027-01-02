import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BaseService } from './base.service';
import { environment } from '../../../environments/environment';
import {
  ClientContractParticipant,
  CreateMeetingPayload,
  MeetCardData,
  MeetingAiSummary,
  MeetingTranscriptEntry
} from '../models/meet.model';

@Injectable({
  providedIn: 'root'
})
export class MeetingService extends BaseService {
  private readonly apiUrl = `${environment.apiGatewayUrl}/meetings`;

  getSocketBaseUrl(): string {
    return (environment.apiGatewayUrl || 'http://localhost:5000/api').replace(/\/api\/?$/, '');
  }

  getMyMeetings(): Observable<{ success: boolean; meetings: MeetCardData[] }> {
    return this.get(`${this.apiUrl}/my-meetings`);
  }

  getClientContractsForMeeting(): Observable<{ success: boolean; items: ClientContractParticipant[] }> {
    return this.get(`${this.apiUrl}/client-contracts`);
  }

  createMeeting(payload: CreateMeetingPayload): Observable<{ success: boolean; message: string; meeting: MeetCardData }> {
    return this.post(`${this.apiUrl}`, payload);
  }

  getMeetingBySessionId(sessionId: string): Observable<{ success: boolean; meeting: MeetCardData }> {
    return this.get(`${this.apiUrl}/session/${encodeURIComponent(sessionId)}`);
  }

  completeMeetingSession(
    sessionId: string,
    payload: {
      recordingBlob?: Blob | null;
      recordingFileName?: string;
      durationSeconds: number;
      transcript: MeetingTranscriptEntry[];
      aiSummary?: MeetingAiSummary | null;
    }
  ): Observable<{ success: boolean; message: string; meeting: MeetCardData }> {
    const formData = new FormData();
    formData.append('durationSeconds', String(payload.durationSeconds || 0));
    formData.append('transcript', JSON.stringify(payload.transcript || []));

    if (payload.aiSummary) {
      formData.append('aiSummary', JSON.stringify(payload.aiSummary));
    }

    if (payload.recordingBlob && payload.recordingBlob.size > 0) {
      const fileName = payload.recordingFileName || `${sessionId}-recording.webm`;
      formData.append('recording', payload.recordingBlob, fileName);
    }

    return this.post(`${this.apiUrl}/session/${encodeURIComponent(sessionId)}/complete`, formData);
  }
}
