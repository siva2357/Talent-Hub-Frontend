import {
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { io, Socket } from 'socket.io-client';
import {
  MeetCardData,
  MeetingAiSummary,
  MeetingTranscriptEntry,
  MeetingType
} from '../../../core/models/meet.model';
import { MeetingService } from '../../../core/services/meeting.service';
import { TokenService } from '../../../core/services/token.service';
import { ToastService } from '../../../core/services/ui/toast.service';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { Chip } from '../../../library/ui/components/chip/chip';

export interface MeetingChatMessage {
  id: string;
  sender: string;
  isSelf: boolean;
  text: string;
  time: string;
}

@Component({
  selector: 'app-meeting-page',
  standalone: true,
  imports: [CommonModule, FormsModule, Button, Badge, Chip],
  templateUrl: './meeting-page.html',
  styleUrl: './meeting-page.css'
})
export class MeetingPage implements OnInit, OnDestroy {
  @ViewChild('localLobbyVideo') localLobbyVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('localCallVideo') localCallVideoRef?: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideoRef?: ElementRef<HTMLVideoElement>;

  // Stage flow: Pre-Join Lobby -> Active 1-on-1 Call -> Post-Meeting AI Summary & Recording
  stage: 'lobby' | 'in-call' | 'summary' = 'lobby';

  // Meeting metadata
  sessionId = '';
  meetingMode: 'contract' | 'interview' = 'contract';
  meetingType: MeetingType = 'Interview';
  contractTitle = 'Contract Discussion';
  meetingTitle = '1-on-1 Video Meeting';
  participantName = 'Participant';
  currentUserName = 'You';
  currentUserId = '';
  currentUserRole = '';
  meetingDate = '';
  meetingTime = '';
  meetingData: MeetCardData | null = null;
  isLoadingSession = false;

  // Media & WebRTC states
  isMicOn = true;
  isCameraOn = true;
  isScreenSharing = false;
  hasLocalVideo = false;
  hasLocalAudio = false;
  mediaError = '';

  isRemoteConnected = false;
  hasRemoteVideo = false;
  isRemoteMuted = false;
  remoteCameraOff = false;

  // Recording & AI Note Capture states
  isRecording = false;
  isSpeechSupported = false;
  isSpeechListening = false;
  interimSpeechText = '';
  transcriptEntries: MeetingTranscriptEntry[] = [];
  manualNoteInput = '';

  // Post-call Upload & Static AI Summary states
  isUploadingRecording = false;
  uploadError = '';
  completedRecordingUrl = '';
  localPreviewBlobUrl = '';
  aiSummary: MeetingAiSummary | null = null;

  // Side drawer state
  sidePanel: 'none' | 'chat' | 'notes' | 'info' = 'none';
  chatInput = '';
  copiedRoomId = false;

  chatMessages: MeetingChatMessage[] = [
    {
      id: 'welcome-1',
      sender: 'System',
      isSelf: false,
      text: 'Welcome to your private 1-on-1 TalentHub meeting room. Audio/video is encrypted peer-to-peer.',
      time: 'Just now'
    }
  ];

  // Elapsed call timer
  elapsedSeconds = 0;
  private timerHandle: ReturnType<typeof setInterval> | null = null;

  // Live WebRTC / Socket / MediaRecorder / Speech handles
  private socket: Socket | null = null;
  private peerConnection: RTCPeerConnection | null = null;
  private remoteSocketId: string | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordCanvas: HTMLCanvasElement | null = null;
  private recordDrawTimer: ReturnType<typeof setInterval> | null = null;
  private audioContext: AudioContext | null = null;
  private speechRecognition: any = null;
  private isEndingCall = false;

  private readonly rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private meetingService: MeetingService,
    private tokenService: TokenService,
    private toastService: ToastService,
    private ngZone: NgZone
  ) {
    const navState = this.router.getCurrentNavigation()?.extras?.state as
      | { meeting?: MeetCardData }
      | undefined;
    if (navState?.meeting) {
      this.meetingData = navState.meeting;
    }
  }

  ngOnInit(): void {
    this.currentUserRole = this.tokenService.getRole() || 'Member';
    this.currentUserName = this.currentUserRole.toLowerCase() === 'client' ? 'Client' : 'Freelancer';
    this.extractUserIdFromToken();

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    this.isSpeechSupported = !!SpeechRec;

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') || 'TH-MEET-PREVIEW';
      this.sessionId = id;
      this.hydrateMeetingFromBackend(id);
    });

    this.route.queryParamMap.subscribe((query) => {
      const modeParam = query.get('mode');
      this.meetingMode = modeParam === 'interview' ? 'interview' : 'contract';

      const typeParam = query.get('meetingType') as MeetingType | null;
      if (typeParam === 'Interview' || typeParam === 'Daily Scrum' || typeParam === 'Final Kickoff') {
        this.meetingType = typeParam;
      } else {
        this.meetingType = this.meetingMode === 'interview' ? 'Interview' : 'Daily Scrum';
      }

      if (query.get('title')) this.contractTitle = query.get('title')!;
      if (query.get('meetingTitle')) this.meetingTitle = query.get('meetingTitle')!;
      if (query.get('participant')) this.participantName = query.get('participant')!;
      if (query.get('date')) this.meetingDate = query.get('date')!;
      if (query.get('time')) this.meetingTime = query.get('time')!;

      this.applyMeetingData(this.meetingData);
    });

    this.initLobbyMedia();
  }

  ngOnDestroy(): void {
    this.cleanupAllResources();
    if (this.localPreviewBlobUrl) {
      URL.revokeObjectURL(this.localPreviewBlobUrl);
    }
  }

  private extractUserIdFromToken(): void {
    try {
      const token = this.tokenService.getToken();
      if (!token) return;
      const parts = token.split('.');
      if (parts.length < 2) return;
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      this.currentUserId = payload.userId || payload.id || payload._id || '';
    } catch {
      this.currentUserId = '';
    }
  }

  private hydrateMeetingFromBackend(sessionId: string): void {
    if (!sessionId || sessionId === 'room' || sessionId === 'TH-MEET-PREVIEW') return;
    this.isLoadingSession = true;
    this.meetingService.getMeetingBySessionId(sessionId).subscribe({
      next: (res) => {
        this.isLoadingSession = false;
        if (res.success && res.meeting) {
          this.meetingData = res.meeting;
          this.applyMeetingData(res.meeting);
        }
      },
      error: (err) => {
        this.isLoadingSession = false;
        console.warn('Could not fetch meeting session from API, using route metadata:', err?.error?.message || err);
      }
    });
  }

  private applyMeetingData(data: MeetCardData | null): void {
    if (!data) return;
    if (data.sessionId) this.sessionId = data.sessionId;
    if (data.meetingType) this.meetingType = data.meetingType;
    this.meetingMode = data.meetingType === 'Interview' || data.category === 'interview' ? 'interview' : 'contract';
    if (data.contractTitle) this.contractTitle = data.contractTitle;
    if (data.interview?.title) this.meetingTitle = data.interview.title;
    if (data.otherUser?.name) this.participantName = data.otherUser.name;
    if (data.interview?.date) this.meetingDate = data.interview.date;
    if (data.interview?.time) this.meetingTime = data.interview.time;

    const isClient = this.currentUserRole.toLowerCase() === 'client';
    if (isClient && data.client?.name) {
      this.currentUserName = data.client.name;
    } else if (!isClient && data.freelancer?.name) {
      this.currentUserName = data.freelancer.name;
    }
  }

  get formattedElapsedTime(): string {
    const mins = Math.floor(this.elapsedSeconds / 60);
    const secs = this.elapsedSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get formattedDate(): string {
    if (!this.meetingDate) return 'Today';
    const d = new Date(this.meetingDate);
    if (isNaN(d.getTime())) return this.meetingDate;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  get meetingTypeBadgeVariant(): 'primary' | 'info' | 'purple' {
    if (this.meetingType === 'Daily Scrum') return 'info';
    if (this.meetingType === 'Final Kickoff') return 'purple';
    return 'primary';
  }

  getInitials(name: string): string {
    if (!name) return 'TH';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  // =========================================================================
  // MEDIA CAPTURE (LOBBY & CALL)
  // =========================================================================

  private async initLobbyMedia(): Promise<void> {
    this.mediaError = '';
    if (!navigator?.mediaDevices?.getUserMedia) {
      this.mediaError = 'Browser camera/microphone API unavailable. You can still join with chat & AI notes.';
      this.isCameraOn = false;
      this.isMicOn = false;
      return;
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: { echoCancellation: true, noiseSuppression: true }
      });
      this.hasLocalVideo = this.localStream.getVideoTracks().length > 0;
      this.hasLocalAudio = this.localStream.getAudioTracks().length > 0;
      this.isCameraOn = this.hasLocalVideo;
      this.isMicOn = this.hasLocalAudio;
      this.attachLocalVideo();
    } catch {
      // Fallback to audio-only if camera isn't available or blocked
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        this.hasLocalVideo = false;
        this.hasLocalAudio = this.localStream.getAudioTracks().length > 0;
        this.isCameraOn = false;
        this.isMicOn = this.hasLocalAudio;
        this.mediaError = 'Camera unavailable — joined in audio-only mode.';
      } catch {
        this.hasLocalVideo = false;
        this.hasLocalAudio = false;
        this.isCameraOn = false;
        this.isMicOn = false;
        this.mediaError = 'Camera & microphone permission denied or not detected. You can still join the room.';
      }
    }
  }

  private attachLocalVideo(): void {
    setTimeout(() => {
      const target =
        this.stage === 'lobby'
          ? this.localLobbyVideoRef?.nativeElement
          : this.localCallVideoRef?.nativeElement;

      if (target && this.localStream) {
        target.srcObject = this.localStream;
        target.muted = true;
        target.play().catch(() => {});
      }
    }, 60);
  }

  private attachRemoteVideo(): void {
    setTimeout(() => {
      const target = this.remoteVideoRef?.nativeElement;
      if (target && this.remoteStream) {
        target.srcObject = this.remoteStream;
        target.play().catch(() => {});
      }
    }, 60);
  }

  // =========================================================================
  // STAGE TRANSITIONS
  // =========================================================================

  joinMeeting(): void {
    this.stage = 'in-call';
    this.elapsedSeconds = 0;
    this.startTimer();
    this.attachLocalVideo();
    this.connectSignalingSocket();
    this.startAutoRecording();
    if (this.isSpeechSupported) {
      this.startSpeechCapture();
    }
  }

  leaveLobby(): void {
    this.cleanupAllResources();
    this.router.navigate(['/meet-page']);
  }

  async endMeeting(): Promise<void> {
    if (this.isEndingCall) return;
    this.isEndingCall = true;

    this.stopTimer();
    this.stopSpeechCapture();

    // Notify peer via socket before disconnecting
    if (this.socket && this.sessionId) {
      this.socket.emit('end-meeting', { sessionId: this.sessionId });
    }

    // Stop MediaRecorder and obtain the final .webm Blob
    const recordingBlob = await this.stopAutoRecording();

    // Clean up peer connection, sockets, and hardware media tracks
    this.stopScreenShareTracks();
    this.closePeerConnection();
    this.disconnectSocket();
    this.stopLocalMediaTracks();

    // Move to Stage 3: Static AI Summary + Cloud Upload
    this.stage = 'summary';
    this.aiSummary = this.buildLocalStaticSummary();

    if (recordingBlob && recordingBlob.size > 0) {
      this.localPreviewBlobUrl = URL.createObjectURL(recordingBlob);
    }

    this.uploadMeetingCompletion(recordingBlob);
  }

  backToMeetings(): void {
    this.cleanupAllResources();
    this.router.navigate(['/meet-page']);
  }

  // =========================================================================
  // SOCKET.IO & WEBRTC 1-ON-1 SIGNALING
  // =========================================================================

  private connectSignalingSocket(): void {
    const socketUrl = this.meetingService.getSocketBaseUrl();
    this.socket = io(socketUrl, {
      transports: ['websocket', 'polling']
    });

    this.socket.on('connect', () => {
      this.socket?.emit('join-room', {
        sessionId: this.sessionId,
        userId: this.currentUserId,
        userName: this.currentUserName,
        role: this.currentUserRole,
        isMicOn: this.isMicOn,
        isCameraOn: this.isCameraOn
      });
    });

    // If another participant is already in this session, initiate WebRTC Offer
    this.socket.on('room-users', async ({ peers }: { peers: any[] }) => {
      this.ngZone.run(async () => {
        if (Array.isArray(peers) && peers.length > 0) {
          const remotePeer = peers[0];
          this.remoteSocketId = remotePeer.socketId;
          if (remotePeer.userName) this.participantName = remotePeer.userName;
          this.isRemoteConnected = true;
          this.isRemoteMuted = remotePeer.isMicOn === false;
          this.remoteCameraOff = remotePeer.isCameraOn === false;
          await this.initiateWebRTCOffer(remotePeer.socketId);
        }
      });
    });

    // Peer joined after us — wait for their offer
    this.socket.on('peer-joined', ({ peer }: { peer: any }) => {
      this.ngZone.run(() => {
        if (!peer) return;
        this.remoteSocketId = peer.socketId;
        if (peer.userName) this.participantName = peer.userName;
        this.isRemoteConnected = true;
        this.isRemoteMuted = peer.isMicOn === false;
        this.remoteCameraOff = peer.isCameraOn === false;
        this.appendSystemChat(`${peer.userName || this.participantName} joined the meeting.`);
      });
    });

    this.socket.on('webrtc-offer', async ({ fromSocketId, offer, peer }: any) => {
      this.ngZone.run(async () => {
        this.remoteSocketId = fromSocketId;
        if (peer?.userName) this.participantName = peer.userName;
        this.isRemoteConnected = true;

        const pc = this.ensurePeerConnection();
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          this.socket?.emit('webrtc-answer', {
            sessionId: this.sessionId,
            targetSocketId: fromSocketId,
            answer
          });
        } catch (err) {
          console.error('WebRTC offer handling error:', err);
        }
      });
    });

    this.socket.on('webrtc-answer', async ({ answer }: any) => {
      this.ngZone.run(async () => {
        if (!this.peerConnection || !answer) return;
        try {
          await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
        } catch (err) {
          console.error('WebRTC answer handling error:', err);
        }
      });
    });

    this.socket.on('webrtc-ice-candidate', async ({ candidate }: any) => {
      if (!this.peerConnection || !candidate) return;
      try {
        await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('ICE candidate error:', err);
      }
    });

    this.socket.on('media-state', ({ isMicOn, isCameraOn }: any) => {
      this.ngZone.run(() => {
        if (typeof isMicOn === 'boolean') this.isRemoteMuted = !isMicOn;
        if (typeof isCameraOn === 'boolean') this.remoteCameraOff = !isCameraOn;
      });
    });

    this.socket.on('meeting-chat', ({ message }: { message: MeetingChatMessage }) => {
      this.ngZone.run(() => {
        if (!message) return;
        this.chatMessages = [...this.chatMessages, { ...message, isSelf: false }];
      });
    });

    this.socket.on('transcript-entry', ({ entry }: { entry: MeetingTranscriptEntry }) => {
      this.ngZone.run(() => {
        if (!entry?.text) return;
        this.transcriptEntries = [...this.transcriptEntries, entry];
      });
    });

    this.socket.on('peer-left', () => {
      this.ngZone.run(() => {
        this.isRemoteConnected = false;
        this.hasRemoteVideo = false;
        this.remoteStream = null;
        this.closePeerConnection();
        this.appendSystemChat(`${this.participantName} left the room.`);
      });
    });

    this.socket.on('meeting-ended', ({ endedBy }: any) => {
      this.ngZone.run(() => {
        this.toastService.show(`${endedBy || this.participantName} ended the meeting.`, 'info');
        if (this.stage === 'in-call') {
          this.endMeeting();
        }
      });
    });
  }

  private ensurePeerConnection(): RTCPeerConnection {
    if (this.peerConnection) return this.peerConnection;

    const pc = new RTCPeerConnection(this.rtcConfig);
    this.peerConnection = pc;

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && this.socket) {
        this.socket.emit('webrtc-ice-candidate', {
          sessionId: this.sessionId,
          targetSocketId: this.remoteSocketId,
          candidate: event.candidate
        });
      }
    };

    pc.ontrack = (event) => {
      this.ngZone.run(() => {
        const [stream] = event.streams;
        if (stream) {
          this.remoteStream = stream;
          this.isRemoteConnected = true;
          this.hasRemoteVideo = stream.getVideoTracks().length > 0;
          this.attachRemoteVideo();
        }
      });
    };

    pc.onconnectionstatechange = () => {
      this.ngZone.run(() => {
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          this.isRemoteConnected = false;
        }
      });
    };

    return pc;
  }

  private async initiateWebRTCOffer(targetSocketId: string): Promise<void> {
    const pc = this.ensurePeerConnection();
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.socket?.emit('webrtc-offer', {
        sessionId: this.sessionId,
        targetSocketId,
        offer
      });
    } catch (err) {
      console.error('Failed to initiate WebRTC offer:', err);
    }
  }

  // =========================================================================
  // CALL CONTROLS (MIC, CAMERA, SCREEN SHARE, CHAT)
  // =========================================================================

  toggleMic(): void {
    this.isMicOn = !this.isMicOn;
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = this.isMicOn;
    });
    this.emitMediaState();
  }

  toggleCamera(): void {
    this.isCameraOn = !this.isCameraOn;
    this.localStream?.getVideoTracks().forEach((track) => {
      track.enabled = this.isCameraOn;
    });
    if (this.isCameraOn) {
      this.attachLocalVideo();
    }
    this.emitMediaState();
  }

  async toggleScreenShare(): Promise<void> {
    if (this.isScreenSharing) {
      await this.stopScreenShare();
      return;
    }

    if (!navigator?.mediaDevices?.getDisplayMedia) {
      this.toastService.show('Screen sharing is not supported in this browser.', 'warning');
      return;
    }

    try {
      this.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = this.screenStream.getVideoTracks()[0];
      if (!screenTrack) return;

      this.isScreenSharing = true;

      // Replace outgoing video track on RTCPeerConnection
      const videoSender = this.peerConnection?.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(screenTrack);
      }

      // Show screen share in local preview tile
      if (this.localCallVideoRef?.nativeElement) {
        this.localCallVideoRef.nativeElement.srcObject = this.screenStream;
      }

      screenTrack.onended = () => {
        this.ngZone.run(() => {
          this.stopScreenShare();
        });
      };

      this.emitMediaState();
    } catch {
      this.isScreenSharing = false;
    }
  }

  private async stopScreenShare(): Promise<void> {
    this.isScreenSharing = false;
    this.stopScreenShareTracks();

    const camTrack = this.localStream?.getVideoTracks()[0] || null;
    const videoSender = this.peerConnection?.getSenders().find((s) => s.track?.kind === 'video');
    if (videoSender && camTrack) {
      await videoSender.replaceTrack(camTrack).catch(() => {});
    }

    this.attachLocalVideo();
    this.emitMediaState();
  }

  private stopScreenShareTracks(): void {
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
  }

  private emitMediaState(): void {
    if (!this.socket || !this.sessionId) return;
    this.socket.emit('media-state', {
      sessionId: this.sessionId,
      isMicOn: this.isMicOn,
      isCameraOn: this.isCameraOn,
      isScreenSharing: this.isScreenSharing
    });
  }

  toggleSidePanel(panel: 'chat' | 'notes' | 'info'): void {
    this.sidePanel = this.sidePanel === panel ? 'none' : panel;
  }

  copyMeetingId(): void {
    if (!this.sessionId || !navigator?.clipboard) return;
    navigator.clipboard
      .writeText(this.sessionId)
      .then(() => {
        this.copiedRoomId = true;
        setTimeout(() => (this.copiedRoomId = false), 1800);
      })
      .catch(() => {});
  }

  copyRecordingUrl(): void {
    const url = this.completedRecordingUrl;
    if (!url || !navigator?.clipboard) return;
    navigator.clipboard.writeText(url).then(() => {
      this.toastService.show('Cloud recording URL copied!', 'success', 2000);
    });
  }

  sendChatMessage(): void {
    const text = (this.chatInput || '').trim();
    if (!text) return;

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const msg: MeetingChatMessage = {
      id: `msg-${Date.now()}`,
      sender: this.currentUserName,
      isSelf: true,
      text,
      time: now
    };
    this.chatMessages = [...this.chatMessages, msg];
    this.chatInput = '';

    this.socket?.emit('meeting-chat', {
      sessionId: this.sessionId,
      message: msg
    });
  }

  private appendSystemChat(text: string): void {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.chatMessages = [
      ...this.chatMessages,
      { id: `sys-${Date.now()}`, sender: 'System', isSelf: false, text, time: now }
    ];
  }

  // =========================================================================
  // LIVE AI NOTES & SPEECH-TO-TEXT CAPTURE
  // =========================================================================

  toggleSpeechCapture(): void {
    if (this.isSpeechListening) {
      this.stopSpeechCapture();
    } else {
      this.startSpeechCapture();
    }
  }

  private startSpeechCapture(): void {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec || this.isSpeechListening) return;

    try {
      const recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        this.ngZone.run(() => {
          this.isSpeechListening = true;
        });
      };

      recognition.onresult = (event: any) => {
        this.ngZone.run(() => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const phrase = String(event.results[i][0]?.transcript || '').trim();
            if (!phrase) continue;
            if (event.results[i].isFinal) {
              this.pushTranscriptEntry(phrase);
            } else {
              interim += phrase + ' ';
            }
          }
          this.interimSpeechText = interim.trim();
        });
      };

      recognition.onerror = () => {
        this.ngZone.run(() => {
          this.isSpeechListening = false;
        });
      };

      recognition.onend = () => {
        this.ngZone.run(() => {
          if (this.stage === 'in-call' && this.isSpeechListening) {
            try {
              recognition.start();
            } catch {
              this.isSpeechListening = false;
            }
          } else {
            this.isSpeechListening = false;
          }
        });
      };

      this.speechRecognition = recognition;
      recognition.start();
    } catch {
      this.isSpeechListening = false;
    }
  }

  private stopSpeechCapture(): void {
    this.isSpeechListening = false;
    this.interimSpeechText = '';
    if (this.speechRecognition) {
      try {
        this.speechRecognition.onend = null;
        this.speechRecognition.stop();
      } catch {}
      this.speechRecognition = null;
    }
  }

  addManualNote(): void {
    const text = (this.manualNoteInput || '').trim();
    if (!text) return;
    this.pushTranscriptEntry(text);
    this.manualNoteInput = '';
  }

  private pushTranscriptEntry(text: string): void {
    const entry: MeetingTranscriptEntry = {
      speaker: this.currentUserName,
      role: this.currentUserRole,
      text,
      timestamp: this.formattedElapsedTime
    };
    this.transcriptEntries = [...this.transcriptEntries, entry];
    this.socket?.emit('transcript-entry', {
      sessionId: this.sessionId,
      entry
    });
  }

  // =========================================================================
  // AUTOMATIC VIDEO RECORDING (CANVAS COMPOSITOR + AUDIO MIX -> WEBM)
  // =========================================================================

  private startAutoRecording(): void {
    if (typeof MediaRecorder === 'undefined') {
      console.warn('MediaRecorder not supported in this browser.');
      return;
    }

    try {
      this.recordedChunks = [];
      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 540;
      this.recordCanvas = canvas;
      const ctx = canvas.getContext('2d');

      const drawFrame = () => {
        if (!ctx) return;
        // Dark TalentHub studio canvas background
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const remoteEl = this.remoteVideoRef?.nativeElement;
        const localEl = this.localCallVideoRef?.nativeElement;

        const hasRemoteFrame = !!(remoteEl && remoteEl.readyState >= 2 && this.remoteStream && !this.remoteCameraOff);
        const hasLocalFrame = !!(localEl && localEl.readyState >= 2 && (this.isCameraOn || this.isScreenSharing));

        if (hasRemoteFrame && remoteEl) {
          ctx.drawImage(remoteEl, 0, 0, canvas.width, canvas.height);
          if (hasLocalFrame && localEl) {
            ctx.drawImage(localEl, canvas.width - 230, canvas.height - 150, 210, 130);
          }
        } else if (hasLocalFrame && localEl) {
          ctx.drawImage(localEl, 0, 0, canvas.width, canvas.height);
        } else {
          // Draw clean participant placeholder on canvas when camera is off
          ctx.fillStyle = '#1e1b4b';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 26px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${this.meetingType} · ${this.meetingTitle}`, canvas.width / 2, canvas.height / 2 - 12);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '16px Inter, sans-serif';
          ctx.fillText(
            `${this.currentUserName} & ${this.participantName} · Session ${this.sessionId}`,
            canvas.width / 2,
            canvas.height / 2 + 22
          );
        }

        // Session watermark pill
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(16, 14, 340, 32);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 13px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`TalentHub · ${this.sessionId} · ${this.formattedElapsedTime}`, 28, 35);
      };

      drawFrame();
      this.recordDrawTimer = setInterval(drawFrame, 1000 / 12);

      const canvasStream = canvas.captureStream(12);
      const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      // Mix local + remote audio tracks when available
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          this.audioContext = new AudioCtx();
          const dest = this.audioContext.createMediaStreamDestination();
          let attachedAudio = false;

          if (this.localStream && this.localStream.getAudioTracks().length > 0) {
            const localSrc = this.audioContext.createMediaStreamSource(
              new MediaStream(this.localStream.getAudioTracks())
            );
            localSrc.connect(dest);
            attachedAudio = true;
          }
          if (this.remoteStream && this.remoteStream.getAudioTracks().length > 0) {
            const remoteSrc = this.audioContext.createMediaStreamSource(
              new MediaStream(this.remoteStream.getAudioTracks())
            );
            remoteSrc.connect(dest);
            attachedAudio = true;
          }

          if (attachedAudio) {
            combinedTracks.push(...dest.stream.getAudioTracks());
          }
        }
      } catch {
        if (this.localStream) {
          combinedTracks.push(...this.localStream.getAudioTracks());
        }
      }

      const combinedStream = new MediaStream(combinedTracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';

      this.mediaRecorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 650000 })
        : new MediaRecorder(combinedStream);

      this.mediaRecorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          this.recordedChunks.push(ev.data);
        }
      };

      this.mediaRecorder.start(1000);
      this.isRecording = true;
    } catch (err) {
      console.warn('Could not start automatic video recording:', err);
      this.isRecording = false;
    }
  }

  private stopAutoRecording(): Promise<Blob | null> {
    return new Promise((resolve) => {
      this.isRecording = false;

      if (this.recordDrawTimer) {
        clearInterval(this.recordDrawTimer);
        this.recordDrawTimer = null;
      }

      const finalizeCleanup = () => {
        if (this.audioContext) {
          this.audioContext.close().catch(() => {});
          this.audioContext = null;
        }
        this.recordCanvas = null;
      };

      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        finalizeCleanup();
        const blob = this.recordedChunks.length
          ? new Blob(this.recordedChunks, { type: 'video/webm' })
          : null;
        resolve(blob);
        return;
      }

      this.mediaRecorder.onstop = () => {
        finalizeCleanup();
        const blob = this.recordedChunks.length
          ? new Blob(this.recordedChunks, { type: 'video/webm' })
          : null;
        this.mediaRecorder = null;
        resolve(blob);
      };

      try {
        this.mediaRecorder.stop();
      } catch {
        finalizeCleanup();
        resolve(null);
      }
    });
  }

  // =========================================================================
  // STATIC AI SUMMARY + GCP CLOUD STORAGE UPLOAD
  // =========================================================================

  private buildLocalStaticSummary(): MeetingAiSummary {
    const mins = Math.max(1, Math.round(this.elapsedSeconds / 60));
    const keyPoints = this.transcriptEntries.length
      ? this.transcriptEntries.slice(0, 6).map((t) => `[${t.timestamp}] ${t.speaker}: ${t.text}`)
      : [
          `Completed ${this.meetingType} session for "${this.contractTitle}".`,
          `Aligned on scope, deliverables, and next steps with ${this.participantName}.`,
          'Video recording archived to TalentHub Cloud Storage (Admin Meetings & Participant Access).'
        ];

    const actionItems =
      this.meetingType === 'Interview'
        ? [
            'Review candidate technical discussion points and portfolio alignment.',
            'Update application status and share interview decision.'
          ]
        : this.meetingType === 'Final Kickoff'
          ? [
              'Confirm Phase 1 kickoff tasks and target deadlines in Contract Diary.',
              'Align on weekly milestone review schedule and communication channel.'
            ]
          : [
              'Track today’s blockers and progress updates in the Contract Diary.',
              'Prepare completed deliverables for the next Daily Scrum check-in.'
            ];

    return {
      headline: `${this.meetingType} AI Summary · ${this.meetingTitle}`,
      overview: this.transcriptEntries.length
        ? `Captured ${this.transcriptEntries.length} discussion note(s) during this ${mins}-minute ${this.meetingType} session (${this.sessionId}) with ${this.participantName}.`
        : `Completed a ${mins}-minute ${this.meetingType} session (${this.sessionId}) with ${this.participantName}. Recording is archived in Cloud Storage for both participants and Admin review.`,
      keyPoints,
      actionItems,
      sentiment: 'Constructive',
      generatedAt: new Date().toISOString()
    };
  }

  private uploadMeetingCompletion(recordingBlob: Blob | null): void {
    this.isUploadingRecording = true;
    this.uploadError = '';

    this.meetingService
      .completeMeetingSession(this.sessionId, {
        recordingBlob,
        recordingFileName: `${this.sessionId}-${Date.now()}.webm`,
        durationSeconds: this.elapsedSeconds,
        transcript: this.transcriptEntries,
        aiSummary: this.aiSummary
      })
      .subscribe({
        next: (res) => {
          this.isUploadingRecording = false;
          if (res.success && res.meeting) {
            this.completedRecordingUrl =
              res.meeting.recordingUrl || res.meeting.interview?.recordingUrl || '';
            if (res.meeting.aiSummary) {
              this.aiSummary = res.meeting.aiSummary;
            }
            this.toastService.show(
              this.completedRecordingUrl
                ? 'Meeting recording uploaded to Cloud Storage!'
                : 'Meeting summary saved successfully!',
              'success'
            );
          } else {
            this.uploadError = res.message || 'Could not save meeting summary.';
          }
        },
        error: (err) => {
          this.isUploadingRecording = false;
          this.uploadError =
            err.error?.message ||
            'Could not upload recording to Cloud Storage. Local preview is still available below.';
          console.error('completeMeetingSession error:', err);
        }
      });
  }

  // =========================================================================
  // CLEANUP HELPERS
  // =========================================================================

  private startTimer(): void {
    this.stopTimer();
    this.timerHandle = setInterval(() => {
      this.elapsedSeconds++;
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  private closePeerConnection(): void {
    if (this.peerConnection) {
      try {
        this.peerConnection.close();
      } catch {}
      this.peerConnection = null;
    }
    this.remoteSocketId = null;
  }

  private disconnectSocket(): void {
    if (this.socket) {
      try {
        this.socket.emit('leave-room');
        this.socket.disconnect();
      } catch {}
      this.socket = null;
    }
  }

  private stopLocalMediaTracks(): void {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
  }

  private cleanupAllResources(): void {
    this.stopTimer();
    this.stopSpeechCapture();
    if (this.recordDrawTimer) {
      clearInterval(this.recordDrawTimer);
      this.recordDrawTimer = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {}
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.stopScreenShareTracks();
    this.closePeerConnection();
    this.disconnectSocket();
    this.stopLocalMediaTracks();
  }
}
