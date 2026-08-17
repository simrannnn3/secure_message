export type SensitivityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type MessageStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'SENT'
  | 'DELIVERED'
  | 'VIEWED'
  | 'EXPIRED'
  | 'REVOKED'
  | 'DESTROYED';

export interface User {
  id: string;
  email: string;
  username: string;
  full_name?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Session {
  id: string;
  user_agent?: string | null;
  ip_address?: string | null;
  device_info?: string | null;
  is_current: boolean;
  is_revoked: boolean;
  created_at: string;
  last_active_at: string;
}

export interface Attachment {
  id: string;
  file_name: string;
  file_size: number;
  content_type: string;
  created_at: string;
}

export interface MessageListItem {
  id: string;
  sender_id?: string | null;
  sender_email?: string | null;
  sender_username?: string | null;
  recipient_emails: string[];
  subject: string;
  sensitivity_level: SensitivityLevel;
  status: MessageStatus;
  max_views?: number | null;
  view_count: number;
  require_verification: boolean;
  is_revoked: boolean;
  expires_at?: string | null;
  scheduled_for?: string | null;
  attachment_count: number;
  created_at: string;
}

export interface MessageDetail {
  id: string;
  sender_id?: string | null;
  sender_email?: string | null;
  sender_username?: string | null;
  recipient_emails: string[];
  subject: string;
  content?: string | null;
  sensitivity_level: SensitivityLevel;
  status: MessageStatus;
  max_views?: number | null;
  view_count: number;
  remaining_views?: number | null;
  require_verification: boolean;
  is_verified: boolean;
  is_revoked: boolean;
  revoked_at?: string | null;
  expires_at?: string | null;
  scheduled_for?: string | null;
  attachments: Attachment[];
  created_at: string;
  is_sender: boolean;
}

export interface SecurityRecommendation {
  view_once: boolean;
  max_views: number | null;
  expiration_minutes: number;
  require_verification: boolean;
  preset_name: 'Normal' | 'Private' | 'Highly Sensitive' | 'Custom';
}

export interface CategoryDetail {
  category: string;
  description: string;
  match_count: number;
  sample_redacted?: string | null;
}

export interface AIAnalysisResult {
  level: SensitivityLevel;
  confidence: number;
  categories: string[];
  category_details: CategoryDetail[];
  reason: string;
  recommendation: SecurityRecommendation;
  metadata?: Record<string, any>;
}

export interface ShareLink {
  id: string;
  message_id: string;
  share_url: string;
  token: string;
  has_password: boolean;
  max_views?: number | null;
  view_count: number;
  expires_at?: string | null;
  require_verification: boolean;
  is_active: boolean;
  created_at: string;
}

export interface SharedMessageDetail {
  id: string;
  subject: string;
  content?: string | null;
  sensitivity_level: SensitivityLevel;
  status: MessageStatus;
  max_views?: number | null;
  view_count: number;
  remaining_views?: number | null;
  expires_at?: string | null;
  requires_password?: boolean;
  requires_otp?: boolean;
  attachments: Attachment[];
  created_at: string;
}

export interface SecurityEvent {
  id: string;
  user_id?: string | null;
  event_type: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  ip_address?: string | null;
  user_agent?: string | null;
  details?: Record<string, any> | null;
  created_at: string;
}

export interface MessageStats {
  total_inbox: number;
  unread_inbox: number;
  total_sent: number;
  expiring_soon: number;
  revoked_count: number;
  security_alerts: number;
}
