import { Injectable, NgZone, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TokenService } from './token.service';
import {
  APIErrorResponse,
  APIResponse,
  ChatRequest,
  ChatResponseData,
  ChatStreamEvent,
  ContractGenerateRequest,
  ContractGenerateResponseData,
  ContractMatchRequest,
  ContractMatchResponseData,
  ContractQuestionsRequest,
  ContractQuestionsResponseData,
  DeleteSessionData,
  FeedbackSummaryResponseData,
  FinancialAdvisorResponseData,
  FreelancerFinancialReportData,
  MeetingInsightsResponseData,
  ReportAnalyzerQueryOptions,
  ReportAnalyzerResponseData,
  SessionHistoryData,
  TalentMatchRequest,
  TalentMatchResponseData,
  TrustScoreRequest,
  TrustScoreResponseData
} from '../models/ai-intelligence.model';

export interface AiServiceError {
  status: number;
  code: string;
  message: string;
}

@Injectable({
  providedIn: 'root'
})
export class AiIntelligenceService {
  private http = inject(HttpClient);
  private tokenService = inject(TokenService);
  private ngZone = inject(NgZone);

  private readonly baseUrl = ((environment as { aiIntelligenceUrl?: string }).aiIntelligenceUrl || '').replace(/\/+$/, '');
  private readonly chatBaseUrl = `${this.baseUrl}/api/v1/chat`;
  private readonly defaultAppCode = (environment as { appCode?: string }).appCode || 'TH';

  private readonly agentsBaseUrl = `${this.baseUrl}/api/v1/agents/${this.defaultAppCode.toLowerCase()}`;

  private buildJsonHeaders(): HttpHeaders {
    return new HttpHeaders({ 'Content-Type': 'application/json' });
  }

  private normalizeRequest(payload: Omit<ChatRequest, 'app_code'> & { app_code?: string }): ChatRequest {
    return {
      ...payload,
      app_code: payload.app_code || this.defaultAppCode,
      session_id: payload.session_id ?? null,
      user_id: payload.user_id !== undefined ? payload.user_id : this.resolveUserId()
    };
  }

  /**
   * 1. Send Chat Message (Standard JSON)
   * POST /api/v1/chat/completions
   */
  sendMessage(payload: Omit<ChatRequest, 'app_code'> & { app_code?: string }): Observable<APIResponse<ChatResponseData>> {
    const body = this.normalizeRequest(payload);
    return this.http.post<APIResponse<ChatResponseData>>(
      `${this.chatBaseUrl}/completions`,
      body,
      { headers: this.buildJsonHeaders() }
    );
  }

  /**
   * 2. Stream Chat Message (Real-Time Typing UI via SSE)
   * POST /api/v1/chat/completions/stream
   */
  streamMessage(payload: Omit<ChatRequest, 'app_code'> & { app_code?: string }): Observable<ChatStreamEvent> {
    const body = this.normalizeRequest(payload);

    return new Observable<ChatStreamEvent>((subscriber) => {
      const controller = new AbortController();

      (async () => {
        try {
          const response = await fetch(`${this.chatBaseUrl}/completions/stream`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'text/event-stream'
            },
            body: JSON.stringify(body),
            signal: controller.signal
          });

          if (!response.ok) {
            let errorCode = 'CHAT_STREAM_ERROR';
            let errorMessage = `Request failed with status ${response.status}`;

            try {
              const errJson = (await response.json()) as APIErrorResponse;
              errorCode = errJson?.error?.code || errorCode;
              errorMessage = errJson?.error?.message || errJson?.message || errorMessage;
            } catch {
              // Keep fallback message when body is not JSON
            }

            const serviceErr: AiServiceError = {
              status: response.status,
              code: errorCode,
              message: errorMessage
            };
            this.ngZone.run(() => subscriber.error(serviceErr));
            return;
          }

          if (!response.body) {
            this.ngZone.run(() =>
              subscriber.error({
                status: 500,
                code: 'STREAM_UNAVAILABLE',
                message: 'Readable stream is not available in this browser.'
              } as AiServiceError)
            );
            return;
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let buffer = '';

          const dispatchBlock = (rawBlock: string): void => {
            const lines = rawBlock.split(/\r?\n/);
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of lines) {
              if (!line || line.startsWith(':')) continue;
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (!dataLines.length) return;
            const rawData = dataLines.join('\n');

            try {
              const parsed = JSON.parse(rawData);
              if (eventName === 'metadata') {
                this.ngZone.run(() => subscriber.next({ type: 'metadata', data: parsed }));
              } else if (eventName === 'token') {
                this.ngZone.run(() => subscriber.next({ type: 'token', data: parsed }));
              } else if (eventName === 'done') {
                this.ngZone.run(() => subscriber.next({ type: 'done', data: parsed }));
              } else if (eventName === 'error') {
                const streamErr: AiServiceError = {
                  status: parsed?.status || 500,
                  code: parsed?.code || parsed?.error?.code || 'STREAM_ERROR',
                  message: parsed?.message || parsed?.error?.message || 'Streaming error occurred.'
                };
                this.ngZone.run(() => subscriber.error(streamErr));
              }
            } catch (parseErr) {
              console.warn('Ignored malformed SSE chunk:', rawData, parseErr);
            }
          };

          while (true) {
            const { value, done } = await reader.read();
            if (done) {
              if (buffer.trim()) {
                dispatchBlock(buffer);
              }
              break;
            }

            buffer += decoder.decode(value, { stream: true });
            const blocks = buffer.split(/\r?\n\r?\n/);
            buffer = blocks.pop() || '';

            for (const block of blocks) {
              if (block.trim()) {
                dispatchBlock(block);
              }
            }
          }

          this.ngZone.run(() => subscriber.complete());
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            return;
          }
          const serviceErr: AiServiceError = {
            status: 0,
            code: 'NETWORK_ERROR',
            message: 'Unable to reach TalentHub AI service. Please make sure the AI server is running.'
          };
          this.ngZone.run(() => subscriber.error(serviceErr));
        }
      })();

      return () => {
        controller.abort();
      };
    });
  }

  /**
   * 3. Get Chat Session History
   * GET /api/v1/chat/sessions/{session_id}
   */
  getSessionHistory(sessionId: string): Observable<APIResponse<SessionHistoryData>> {
    return this.http.get<APIResponse<SessionHistoryData>>(
      `${this.chatBaseUrl}/sessions/${encodeURIComponent(sessionId)}`
    );
  }

  /**
   * 4. Delete / Clear Chat Session
   * DELETE /api/v1/chat/sessions/{session_id}
   */
  deleteSession(sessionId: string): Observable<APIResponse<DeleteSessionData>> {
    return this.http.delete<APIResponse<DeleteSessionData>>(
      `${this.chatBaseUrl}/sessions/${encodeURIComponent(sessionId)}`
    );
  }

  // =========================================================
  // Contract Generator Agents
  // =========================================================

  /**
   * Step 1 (Human-in-the-Loop): Generate follow-up contract questions
   * POST /api/v1/agents/th/contract-generator/questions
   */
  getContractFollowUpQuestions(
    payload: ContractQuestionsRequest
  ): Observable<APIResponse<ContractQuestionsResponseData>> {
    return this.http.post<APIResponse<ContractQuestionsResponseData>>(
      `${this.agentsBaseUrl}/contract-generator/questions`,
      payload,
      { headers: this.buildJsonHeaders() }
    );
  }

  /**
   * Step 2 (Guided HITL) or 1-Click Auto: Generate editable Rich Text HTML contract description
   * POST /api/v1/agents/th/contract-generator/generate
   */
  generateContractDescription(
    payload: ContractGenerateRequest
  ): Observable<APIResponse<ContractGenerateResponseData>> {
    return this.http.post<APIResponse<ContractGenerateResponseData>>(
      `${this.agentsBaseUrl}/contract-generator/generate`,
      payload,
      { headers: this.buildJsonHeaders() }
    );
  }

  // =========================================================
  // Talent Matcher Agent
  // =========================================================

  /**
   * Match & rank Top 10 freelancers for client requirements
   * POST /api/v1/agents/th/talent-matcher
   */
  talentMatching(
    payload: TalentMatchRequest
  ): Observable<APIResponse<TalentMatchResponseData>> {
    return this.http.post<APIResponse<TalentMatchResponseData>>(
      `${this.agentsBaseUrl}/talent-matcher`,
      payload,
      { headers: this.buildJsonHeaders() }
    );
  }

  // =========================================================
  // Financial Advisor Agent (Client)
  // =========================================================

  /**
   * Client AI Financial Advisor (spend history, on-time payments & funding plan)
   * GET /api/v1/agents/th/financial-advisor?role=client&currency=INR
   */
  getClientFinancialAdvice(
    role: string = 'client',
    currency: string = 'INR'
  ): Observable<APIResponse<FinancialAdvisorResponseData>> {
    const params = new HttpParams()
      .set('role', role)
      .set('currency', currency);

    return this.http.get<APIResponse<FinancialAdvisorResponseData>>(
      `${this.agentsBaseUrl}/financial-advisor`,
      { params }
    );
  }

  // =========================================================
  // Contract Matcher Agent (Freelancer)
  // =========================================================

  /**
   * Freelancer Contract Matcher (highest shortlist probability & card score percentages)
   * POST /api/v1/agents/th/contract-matcher
   */
  matchContractsForFreelancer(
    payload: ContractMatchRequest
  ): Observable<APIResponse<ContractMatchResponseData>> {
    return this.http.post<APIResponse<ContractMatchResponseData>>(
      `${this.agentsBaseUrl}/contract-matcher`,
      payload,
      { headers: this.buildJsonHeaders() }
    );
  }

  // =========================================================
  // Financial Report Agent (Freelancer)
  // =========================================================

  /**
   * Freelancer AI Earnings Target, Milestones & Growth Report
   * GET /api/v1/agents/th/financial-report
   */
  getFreelancerFinancialReport(): Observable<APIResponse<FreelancerFinancialReportData>> {
    return this.http.get<APIResponse<FreelancerFinancialReportData>>(
      `${this.agentsBaseUrl}/financial-report`
    );
  }

  // =========================================================
  // Trust Score Agent (Freelancer Profile)
  // =========================================================

  /**
   * Compute Freelancer AI Hiring Risk & Trust Score (POST)
   * POST /api/v1/agents/th/trust-score
   */
  computeFreelancerTrustScore(
    payload: TrustScoreRequest
  ): Observable<APIResponse<TrustScoreResponseData>> {
    return this.http.post<APIResponse<TrustScoreResponseData>>(
      `${this.agentsBaseUrl}/trust-score`,
      payload,
      { headers: this.buildJsonHeaders() }
    );
  }

  /**
   * Get Freelancer AI Hiring Risk & Trust Score (GET)
   * GET /api/v1/agents/th/trust-score/{freelancer_id}?contract_ids=...
   */
  getFreelancerTrustScore(
    freelancerId: string,
    contractIds?: string[]
  ): Observable<APIResponse<TrustScoreResponseData>> {
    let params = new HttpParams();
    if (contractIds && contractIds.length > 0) {
      params = params.set('contract_ids', contractIds.join(','));
    }

    return this.http.get<APIResponse<TrustScoreResponseData>>(
      `${this.agentsBaseUrl}/trust-score/${encodeURIComponent(freelancerId)}`,
      { params }
    );
  }

  // =========================================================
  // Feedback Summary Agent (Freelancer)
  // =========================================================

  /**
   * Generate Freelancer AI Feedback Summary for a completed contract
   * GET /api/v1/agents/th/feedback-summary/{contract_id}
   */
  getFeedbackSummary(
    contractId: string
  ): Observable<APIResponse<FeedbackSummaryResponseData>> {
    return this.http.get<APIResponse<FeedbackSummaryResponseData>>(
      `${this.agentsBaseUrl}/feedback-summary/${encodeURIComponent(contractId)}`
    );
  }

  // =========================================================
  // Report Analyzer Agent (Admin)
  // =========================================================

  /**
   * Analyze an individual Admin Report (Users, Contracts, or Financial) with target attainment plan
   * GET /api/v1/agents/th/report-analyzer/{report_id}?period=yearly&role=admin
   */
  analyzeAdminReport(
    reportId: string,
    options: ReportAnalyzerQueryOptions = {}
  ): Observable<APIResponse<ReportAnalyzerResponseData>> {
    let params = new HttpParams()
      .set('period', options.period || 'yearly')
      .set('role', options.role || 'admin');

    if (
      options.target_value !== undefined &&
      options.target_value !== null &&
      !isNaN(Number(options.target_value)) &&
      Number(options.target_value) > 0
    ) {
      params = params.set('target_value', String(options.target_value));
    }

    return this.http.get<APIResponse<ReportAnalyzerResponseData>>(
      `${this.agentsBaseUrl}/report-analyzer/${encodeURIComponent(reportId)}`,
      { params }
    );
  }

  // =========================================================
  // Meeting Insights Agent (Video & Transcript AI Analysis)
  // =========================================================

  /**
   * Generate AI Meeting Insights (summary, highlights, action items, interview evaluation)
   * GET /api/v1/agents/th/meeting-insights/{session_id}
   */
  getMeetingInsights(
    sessionId: string
  ): Observable<APIResponse<MeetingInsightsResponseData>> {
    return this.http.get<APIResponse<MeetingInsightsResponseData>>(
      `${this.agentsBaseUrl}/meeting-insights/${encodeURIComponent(sessionId)}`
    );
  }

  /**
   * Safely extracts current user ID from JWT payload when signed in.
   */
  resolveUserId(): string | null {
    const token = this.tokenService.getToken();
    if (!token) return null;

    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));
      const rawId = payload?.id?._id || payload?.id || payload?._id || payload?.sub || null;
      return rawId ? String(rawId) : null;
    } catch {
      return null;
    }
  }

  /**
   * Normalizes errors from HttpClient or SSE streaming.
   */
  extractError(err: unknown): AiServiceError {
    if (err && typeof err === 'object' && 'code' in err && 'status' in err && 'message' in err) {
      return err as AiServiceError;
    }
    if (err instanceof HttpErrorResponse) {
      const body = err.error as APIErrorResponse | null;
      return {
        status: err.status,
        code: body?.error?.code || 'HTTP_ERROR',
        message: body?.error?.message || body?.message || err.message || 'AI request failed.'
      };
    }
    return {
      status: 0,
      code: 'UNKNOWN_ERROR',
      message: 'Something went wrong while communicating with TalentHub AI.'
    };
  }
}
