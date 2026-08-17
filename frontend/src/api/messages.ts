import { apiClient } from './client';
import { MessageListItem, MessageDetail, MessageStats } from '../types';

export interface CreateMessagePayload {
  recipient_emails: string[];
  subject: string;
  content: string;
  sensitivity_level: string;
  max_views?: number | null;
  expiration_minutes?: number;
  expires_at?: string | null;
  scheduled_for?: string | null;
  require_verification: boolean;
  ai_applied_preset?: string;
  ai_user_overrode?: boolean;
  ai_detected_categories?: string[];
  ai_confidence?: number;
  ai_recommendation?: Record<string, any>;
}

export const messagesApi = {
  async getInbox(params?: {
    search?: string;
    unread_only?: boolean;
    sensitivity?: string;
    limit?: number;
    offset?: number;
  }): Promise<MessageListItem[]> {
    const res = await apiClient.get('/messages/inbox', { params });
    return res.data;
  },

  async getSent(params?: {
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<MessageListItem[]> {
    const res = await apiClient.get('/messages/sent', { params });
    return res.data;
  },

  async getStats(): Promise<MessageStats> {
    const res = await apiClient.get('/messages/stats');
    return res.data;
  },

  async getMessage(id: string): Promise<MessageDetail> {
    const res = await apiClient.get(`/messages/${id}`);
    return res.data;
  },

  async sendMessage(payload: CreateMessagePayload): Promise<MessageListItem> {
    const res = await apiClient.post('/messages', payload);
    return res.data;
  },

  async revokeMessage(id: string): Promise<MessageListItem> {
    const res = await apiClient.post(`/messages/${id}/revoke`);
    return res.data;
  },

  async requestOTP(messageId: string): Promise<{ debug_otp?: string; message: string }> {
    const res = await apiClient.post(`/messages/${messageId}/request-otp`);
    return res.data;
  },

  async verifyOTP(messageId: string, otp: string): Promise<{ message: string }> {
    const res = await apiClient.post(`/messages/${messageId}/verify-otp`, { otp });
    return res.data;
  },

  async uploadAttachment(messageId: string, file: File) {
    const formData = new FormData();
    formData.append('message_id', messageId);
    formData.append('file', file);
    const res = await apiClient.post('/attachments/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
};
