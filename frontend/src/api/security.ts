import { apiClient } from './client';
import { SecurityEvent, AIAnalysisResult, User } from '../types';

export const securityApi = {
  async getActivity(params?: {
    event_type?: string;
    severity?: string;
    limit?: number;
    offset?: number;
  }): Promise<SecurityEvent[]> {
    const res = await apiClient.get('/security/activity', { params });
    return res.data;
  },

  async getAlerts(): Promise<Array<{ alert_type: string; description: string; severity: string; timestamp: string }>> {
    const res = await apiClient.get('/security/alerts');
    return res.data;
  },
};

export const aiApi = {
  async analyzeContent(subject: string, content: string): Promise<AIAnalysisResult> {
    const res = await apiClient.post('/ai/analyze', { subject, content });
    return res.data;
  },
};

export const usersApi = {
  async searchUsers(query: string): Promise<User[]> {
    const res = await apiClient.get('/users/search', { params: { q: query } });
    return res.data;
  },

  async updateProfile(data: { full_name?: string }): Promise<User> {
    const res = await apiClient.put('/users/profile', data);
    return res.data;
  },
};
