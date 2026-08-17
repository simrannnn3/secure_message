import { apiClient } from './client';
import { ShareLink, SharedMessageDetail } from '../types';

export const shareApi = {
  async createShareLink(data: {
    message_id: string;
    password?: string;
    max_views?: number;
    expiration_minutes?: number;
    require_verification?: boolean;
  }): Promise<ShareLink> {
    const res = await apiClient.post('/share', data);
    return res.data;
  },

  async accessSharedMessage(
    token: string,
    data: { password?: string; recipient_email?: string; otp?: string } = {}
  ): Promise<SharedMessageDetail> {
    const res = await apiClient.post(`/share/${token}/access`, data);
    return res.data;
  },
};
