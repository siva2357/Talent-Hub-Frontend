export type THRole = 'public' | 'client' | 'freelancer' | 'admin';

export interface ChatRequest {
  app_code: string;
  role: THRole;
  message: string;
  session_id?: string | null;
  user_id?: string | null;
  top_k?: number;
  min_similarity?: number;
  metadata?: Record<string, unknown>;
}

export interface ChatCitation {
  index: number;
  document_id: string;
  document_title: string;
  scope: string;
  namespace: string;
  chunk_id: string;
  score: number;
  excerpt: string;
  source_url: string;
}

export interface RagScopeContext {
  app_code: string;
  role: THRole;
  allowed_scopes: string[];
  namespaces: string[];
}

export interface ChatResponseData {
  session_id: string;
  answer: string;
  context: RagScopeContext;
  citations: ChatCitation[];
  provider: string;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
}

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
  citations: ChatCitation[];
  created_at: string;
}

export interface SessionHistoryData {
  session_id: string;
  app_code: string;
  role: THRole;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  messages: ChatTurn[];
}

export interface DeleteSessionData {
  session_id: string;
  deleted: boolean;
}

export interface APIResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface APIErrorResponse {
  success: false;
  error?: {
    code?: string;
    message?: string;
  };
  message?: string;
}

export interface ChatStreamMetadata {
  session_id: string;
  context: RagScopeContext;
  citations: ChatCitation[];
  provider: string;
  model: string;
}

export type ChatStreamEvent =
  | { type: 'metadata'; data: ChatStreamMetadata }
  | { type: 'token'; data: { delta: string } }
  | { type: 'done'; data: { session_id: string } };

// =========================================================
// CONTRACT GENERATOR AGENT
// =========================================================

export type ContractGeneratorMode = 'guided' | 'auto';

export type ContractQuestionInputType = 'single_select' | 'multi_select' | 'text';

export interface ContractQuestionsRequest {
  contract_title: string;
  contract_type: string;
  contract_category: string;
  contract_subject: string;
}

export interface ContractFollowUpQuestion {
  id: string;
  question: string;
  input_type: ContractQuestionInputType;
  options: string[];
  allow_custom: boolean;
  required: boolean;
  placeholder: string | null;
}

export interface ContractQuestionsResponseData {
  app_code: string;
  agent: string;
  questions: ContractFollowUpQuestion[];
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
}

export interface ContractQuestionAnswer {
  question_id: string;
  question: string;
  answer: string | string[];
}

export interface ContractGenerateRequest extends ContractQuestionsRequest {
  mode: ContractGeneratorMode;
  answers?: ContractQuestionAnswer[];
}

export interface ContractGenerateResponseData {
  app_code: string;
  agent: string;
  mode: ContractGeneratorMode;
  description: string;
  plain_text: string;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
}

// =========================================================
// TALENT MATCHER AGENT
// =========================================================

export type TalentMatchExperience = 'beginner' | 'intermediate' | 'expert';

export type TalentMatchAvailability = 'part_time' | 'full_time';

export type TalentMatchScoreRange = '0-55%' | '55-85%' | '85-100%' | 'all';

export interface TalentMatchRequest {
  skills?: string[];
  experience?: TalentMatchExperience | null;
  availability?: TalentMatchAvailability | null;
  score_range?: TalentMatchScoreRange;
  top_k?: number;
}

export interface TalentMatchFiltersApplied {
  skills: string[];
  experience: string | null;
  availability: string | null;
  score_range: string;
  top_k: number;
}

export interface TalentMatchItem {
  rank: number;
  freelancer_id: string;
  user_id: string;
  full_name: string;
  email: string;
  profile_photo: string;
  country: string;
  city: string;
  state: string;
  skills: string[];
  availability: string[];
  experience_level: string;
  active_contracts: number;
  completed_contracts: number;
  talent_score: number;
  score_bucket: string;
  score_is_estimated: boolean;
  match_score: number;
  matched_skills: string[];
  missing_skills: string[];
  match_reason: string;
}

export interface TalentMatchResponseData {
  app_code: string;
  agent: string;
  tool_used: string;
  filters_applied: TalentMatchFiltersApplied;
  total_evaluated: number;
  total_matched: number;
  ai_ranked: boolean;
  model: string;
  matches: TalentMatchItem[];
}

// =========================================================
// FINANCIAL ADVISOR AGENT (CLIENT)
// =========================================================

export type FinancialInsightSeverity = 'positive' | 'warning' | 'negative' | 'info' | 'neutral';

export interface FinancialAdvisorMetrics {
  currency: string;
  total_balance: number;
  total_spent: number;
  escrow_balance: number;
  upcoming_payments: number;
  platform_fees_paid: number;
  platform_fee_percent: number;
  total_outflow: number;
  total_outflow_formatted: string;
  total_outflow_subtitle: string;
  contracts_count: number;
  current_avg_contract: number;
  current_avg_contract_formatted: string;
  current_avg_contract_subtitle: string;
  next_invest_ai: number;
  next_invest_ai_formatted: string;
  next_invest_ai_subtitle: string;
  pending_funding: number;
  pending_funding_formatted: string;
  pending_funding_subtitle: string;
}

export interface FinancialAdvisorPaymentBehavior {
  total_invoices: number;
  paid_invoices: number;
  unpaid_or_pending_invoices: number;
  escrow_funded_count: number;
  payments_released_count: number;
  on_time_invoices: number;
  on_time_payment_rate: number;
  reliability_tier: string;
}

export interface FinancialAdvisorInsight {
  id: string;
  icon: string;
  severity: FinancialInsightSeverity | string;
  title: string;
  description: string;
}

export interface FinancialAdvisorResponseData {
  app_code: string;
  agent: string;
  role: string;
  tools_used: string[];
  title: string;
  subtitle: string;
  summary: string;
  metrics: FinancialAdvisorMetrics;
  payment_behavior: FinancialAdvisorPaymentBehavior;
  insights: FinancialAdvisorInsight[];
  ai_outlook: string;
  ai_generated: boolean;
  model: string;
}

// =========================================================
// CONTRACT MATCHER AGENT (FREELANCER)
// =========================================================

export interface ContractMatchRequest {
  skills?: string[];
  category?: string | null;
  budget?: number | null;
  top_k?: number;
}

export interface ContractMatchItem {
  rank: number;
  contract_id: string;
  contract_title: string;
  client_name: string;
  industry: string;
  estimated_budget: number;
  estimated_budget_formatted: string;
  contract_type: string;
  contract_subject: string;
  total_duration: string;
  status: string;
  has_applied: boolean;
  has_saved: boolean;
  description_preview: string;
  score_percent: number;
  shortlist_chance_percent: number;
  shortlist_tier: string;
  score_is_ai_estimated: boolean;
  skill_match_percent: number;
  category_match_percent: number;
  budget_match_percent: number;
  matched_skills: string[];
  missing_skills: string[];
  match_reason: string;
}

export interface ContractMatchResponseData {
  app_code: string;
  agent: string;
  role: string;
  tool_used: string;
  total_contracts_fetched: number;
  total_open_evaluated: number;
  total_matched: number;
  ai_ranked: boolean;
  model: string;
  matches: ContractMatchItem[];
}

// =========================================================
// FINANCIAL REPORT AGENT (FREELANCER)
// =========================================================

export interface FreelancerFinancialProgress {
  current_target_label: string;
  stage_badge: string;
  net_earned: number;
  net_earned_formatted: string;
  target_amount: number;
  target_amount_formatted: string;
  target_short_label: string;
  progress_percent: number;
  remaining_amount: number;
  remaining_amount_formatted: string;
  next_target_amount: number;
  next_target_formatted: string;
}

export interface FreelancerFinancialMetrics {
  currency: string;
  gross_earned: number;
  gross_earned_formatted: string;
  platform_fees_deducted: number;
  fee_percent: number;
  gross_earned_subtitle: string;
  net_after_fees: number;
  net_after_fees_formatted: string;
  take_home_percent: number;
  net_after_fees_subtitle: string;
  to_hit_target: number;
  to_hit_target_formatted: string;
  to_hit_target_subtitle: string;
  recommended_next_contract: number;
  recommended_next_formatted: string;
  contracts_to_target: number;
  recommended_next_subtitle: string;
  total_contracts: number;
  completed_contracts: number;
  active_contracts: number;
  total_phases: number;
  paid_phases: number;
}

export interface FreelancerFinancialMilestone {
  id: string;
  label: string;
  amount: number;
  amount_formatted: string;
  short_label: string;
  status: 'completed' | 'achieved' | 'active' | 'locked' | string;
}

export interface FreelancerGrowthActionCard {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface FreelancerGrowthRecommendation {
  headline: string;
  summary: string;
  action_cards: FreelancerGrowthActionCard[];
}

export interface FreelancerFinancialReportData {
  app_code: string;
  agent: string;
  role: string;
  tool_used: string;
  title: string;
  subtitle: string;
  progress: FreelancerFinancialProgress;
  metrics: FreelancerFinancialMetrics;
  milestones: FreelancerFinancialMilestone[];
  growth_recommendation: FreelancerGrowthRecommendation;
  ai_generated: boolean;
  model: string;
}

// =========================================================
// TRUST SCORE AGENT (FREELANCER PROFILE)
// =========================================================

export interface TrustScoreRequest {
  freelancer_id: string;
  contract_ids?: string[];
}

export interface TrustScoreRiskBand {
  range: string;
  label: string;
  color: string;
}

export interface TrustScoreSignal {
  label: string;
  value: string;
  status: 'positive' | 'warning' | 'negative' | 'neutral' | string;
}

export interface TrustScoreSignals {
  delivery_track_record: TrustScoreSignal;
  profile_and_verification: TrustScoreSignal;
  ai_hiring_confidence: TrustScoreSignal;
}

export interface TrustScoreCategoryScores {
  quality_of_work: number;
  requirements_and_deliverables: number;
  communication: number;
  timeliness: number;
  behavior_and_professionalism: number;
}

export interface TrustScoreResponseData {
  app_code: string;
  agent: string;
  title: string;
  subtitle: string;
  freelancer_id: string;
  freelancer_name: string;
  trust_score: number;
  out_of: number;
  risk_level: string;
  badge_label: string;
  confidence_label: string;
  score_bucket: string;
  color: 'green' | 'amber' | 'red' | string;
  risk_bands: TrustScoreRiskBand[];
  signals: TrustScoreSignals;
  category_scores?: TrustScoreCategoryScores;
  contracts_evaluated: number;
  feedbacks_analyzed: number;
  average_overall_rating: number | null;
  strengths: string[];
  watchouts: string[];
  ai_summary: string;
  ai_generated: boolean;
  model: string;
}

// =========================================================
// FEEDBACK SUMMARY AGENT (FREELANCER)
// =========================================================

export interface FeedbackSummaryCategoryScore {
  key: string;
  label: string;
  source_field: string;
  score: number;
  score_formatted: string;
  raw_feedback: string;
}

export interface FeedbackSummaryTakeaway {
  label: string;
  text: string;
  tone: 'positive' | 'warning' | 'negative' | 'info' | string;
}

export interface FeedbackSummaryResponseData {
  app_code: string;
  agent: string;
  title: string;
  subtitle: string;
  contract_id: string;
  feedback_id: string;
  client_name: string;
  freelancer_name: string;
  overall_rating: number;
  performance_score: number;
  out_of: number;
  performance_badge: string;
  badge_tone: 'positive' | 'warning' | 'negative' | string;
  trust_signal: string;
  trust_signal_label: string;
  ai_overview: string;
  category_scores: FeedbackSummaryCategoryScore[];
  pros_count: number;
  cons_count: number;
  pros: string[];
  cons: string[];
  key_strength: FeedbackSummaryTakeaway;
  next_contract_tip: FeedbackSummaryTakeaway;
  ai_generated: boolean;
  model: string;
}

// =========================================================
// REPORT ANALYZER AGENT (ADMIN)
// =========================================================

export type ReportAnalyzerPeriod = 'yearly' | 'quarterly' | 'monthly';

export type ReportAnalyzerTone = 'positive' | 'warning' | 'danger' | 'neutral' | 'info' | string;

export interface ReportAnalyzerQueryOptions {
  period?: ReportAnalyzerPeriod;
  target_value?: number | null;
  role?: string;
}

export interface ReportAnalyzerKpi {
  key: string;
  label: string;
  value: number;
  value_formatted: string;
  subtitle: string;
  tone: ReportAnalyzerTone;
}

export interface ReportAnalyzerTargetPlan {
  metric_label: string;
  current_value: number;
  current_formatted: string;
  target_value: number;
  target_formatted: string;
  gap_value: number;
  gap_formatted: string;
  progress_percent: number;
  units_needed: number;
  units_needed_label: string;
}

export interface ReportAnalyzerTrendSummary {
  total_periods: number;
  active_periods: number;
  peak_period: string;
  peak_value1: number;
  peak_value2: number;
  series1_total: number;
  series2_total: number;
}

export interface ReportAnalyzerActionItem {
  title: string;
  impact: string;
  description: string;
}

export interface ReportAnalyzerResponseData {
  app_code: string;
  agent: string;
  tools_used: string[];
  title: string;
  subtitle: string;
  report_id: string;
  report_title: string;
  report_description: string;
  category: string;
  period: string;
  records_analyzed: number;
  health_badge: string;
  health_tone: ReportAnalyzerTone;
  executive_summary: string;
  kpis: ReportAnalyzerKpi[];
  target_plan: ReportAnalyzerTargetPlan;
  trend_summary: ReportAnalyzerTrendSummary;
  category_breakdown: Record<string, unknown>;
  key_insights: string[];
  action_plan: ReportAnalyzerActionItem[];
  ai_generated: boolean;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
}

// =========================================================
// MEETING INSIGHTS AGENT (CLIENT — VIDEO & TRANSCRIPT AI)
// =========================================================

export interface MeetingInsightsActionItem {
  task: string;
  owner: string;
  priority: 'high' | 'medium' | 'low' | string;
  due_hint: string;
}

export interface MeetingInsightsHighlight {
  topic: string;
  summary: string;
  timestamp_hint: string;
}

export interface MeetingInsightsInterviewEvaluation {
  communication_score: number;
  technical_clarity_score: number;
  role_fit_score: number;
  strengths: string[];
  concerns: string[];
  hiring_recommendation: string;
}

export interface MeetingInsightsAiSummary {
  headline: string;
  overview: string;
  key_points: string[];
  action_items: string[];
  sentiment: string;
}

export interface MeetingInsightsResponseData {
  app_code: string;
  agent: string;
  tools_used: string[];
  title: string;
  subtitle: string;
  meeting_id: string;
  session_id: string;
  contract_id: string;
  contract_title: string;
  application_id?: string | null;
  meeting_title: string;
  meeting_type: string;
  participants: string[];
  source_mode: string;
  media_url?: string | null;
  media_mime_type?: string | null;
  media_size_bytes?: number | null;
  duration_seconds: number;
  estimated_duration_minutes: number;
  headline: string;
  executive_summary: string;
  sentiment: string;
  sentiment_score: number;
  meeting_outcome: string;
  key_decisions: string[];
  action_items: MeetingInsightsActionItem[];
  discussion_highlights: MeetingInsightsHighlight[];
  key_takeaways: string[];
  interview_evaluation?: MeetingInsightsInterviewEvaluation | null;
  ai_summary?: MeetingInsightsAiSummary | null;
  ai_generated: boolean;
  model: string;
}
