export interface HealthInfo {
  status: string;
  model_name: string;
  litellm_available: boolean;
  has_api_key: boolean;
  approval_threshold: number;
  razorpay_configured?: boolean;
}

export interface InvoiceFile {
  filename: string;
  type: string;
  size_bytes: number;
}

export interface RunStep {
  step: number;
  tool: string;
  arguments: Record<string, unknown>;
  result: Record<string, unknown>;
  status: 'success' | 'error';
}

export interface ApprovalPrompt {
  question: string;
  context: Record<string, unknown>;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  llm_calls: number;
}

export interface RunCompletedPayload {
  run_id: string;
  success: boolean;
  status: string;
  decision: string;
  reason: string;
  final_response: string;
  invoice: Record<string, unknown> | null;
  steps: RunStep[];
  reasoning: {
    source: string;
    model: string | null;
    llm_decisions: number;
    fallback_decisions: number;
  };
  token_usage?: TokenUsage | null;
  verification: {
    passed: boolean;
    safe_halt?: boolean;
    reason?: string;
  };
  report: string;
}

export interface ProcessRunRecord {
  id: number;
  task: string;
  invoice_number: string | null;
  vendor_name: string | null;
  amount: number | null;
  status: string;
  decision: string;
  reason: string | null;
  report: string | null;
  duration_sec?: number | null;
  created_at: string;
}

export interface ErpState {
  vendors: Array<Record<string, unknown>>;
  purchase_orders: Array<Record<string, unknown>>;
  ledger: Array<Record<string, unknown>>;
  processed_invoices: Array<Record<string, unknown>>;
  approval_events: Array<Record<string, unknown>>;
}
