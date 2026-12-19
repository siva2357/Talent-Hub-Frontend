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
