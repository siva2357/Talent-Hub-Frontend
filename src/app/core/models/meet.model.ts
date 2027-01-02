export type MeetingType = 'Interview' | 'Daily Scrum' | 'Final Kickoff';

export interface MeetingTranscriptEntry {
  speaker: string;
  role?: string;
  text: string;
  timestamp: string;
}

export interface MeetingAiSummary {
  headline: string;
  overview: string;
  keyPoints: string[];
  actionItems: string[];
  sentiment?: string;
  generatedAt?: string;
}

export interface ClientContractParticipant {
  contractId: string;
  contractTitle: string;
  contractStatus: string;
  freelancerId: string;
  freelancerName: string;
  freelancerEmail: string;
  applicationId?: string;
  source?: string;
}

export interface CreateMeetingPayload {
  contractId?: string;
  freelancerId: string;
  applicationId?: string;
  meetingType: MeetingType;
  title: string;
  description?: string;
  date: string;
  time?: string;
}

export interface MeetCardData {
  _id: string;
  sessionId?: string;
  meetingType?: MeetingType;
  category?: 'interview' | 'contract';
  contractId?: string;
  applicationId?: string;
  interview: {
    sessionId?: string;
    meetingType?: MeetingType;
    title: string;
    description: string;
    date: string;
    time?: string;
    link?: string;
    status: string;
    feedback?: string;
    recordingUrl?: string;
  };
  contractTitle: string;
  client?: {
    id: string;
    name: string;
    email: string;
  };
  freelancer?: {
    id: string;
    name: string;
    email: string;
  };
  otherUser: {
    name: string;
    email: string;
  };
  recordingUrl?: string;
  recordingFileName?: string;
  recordingSizeBytes?: number;
  durationSeconds?: number;
  transcript?: MeetingTranscriptEntry[];
  aiSummary?: MeetingAiSummary | null;
  applicationStatus: string;
  createdAt?: string;
  updatedAt?: string;
}
