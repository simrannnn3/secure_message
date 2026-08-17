import { apiClient } from './client';
import { AuthResponse, User, Session } from '../types';

export const authApi = {
  async register(data: { email: string; username: string; password: string; full_name?: string }): Promise<User> {
    const res = await apiClient.post('/auth/register', data);
    return res.data;
  },

  async login(data: { username_or_email: string; password: string }): Promise<AuthResponse> {
    const res = await apiClient.post('/auth/login', data);
    return res.data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
    }
  },

  async getMe(): Promise<User> {
    const res = await apiClient.get('/auth/me');
    return res.data;
  },

  async changePassword(data: { current_password: string; new_password: string }): Promise<{ message: string }> {
    const res = await apiClient.post('/auth/change-password', data);
    return res.data;
  },

  async getSessions(): Promise<Session[]> {
    const res = await apiClient.get('/auth/sessions');
    return res.data;
  },

  async revokeSession(sessionId: string): Promise<{ message: string }> {
    const res = await apiClient.delete(`/auth/sessions/${sessionId}`);
    return res.data;
  },
};
