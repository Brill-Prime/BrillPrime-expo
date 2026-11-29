// Admin Service
// Handles admin-specific operations and analytics

import { apiClient, ApiResponse } from './api';
import { authService } from './authService';
import { API_ENDPOINTS } from './apiEndpoints';

export interface SystemMetrics {
  platform: {
    totalUsers: number;
    activeUsers: number;
    onlineDrivers: number;
    activeMerchants: number;
    systemUptime: number | null;
    serverHealth: string;
  };
  transactions: {
    totalTransactions: number;
    todayTransactions: number;
    pendingTransactions: number;
    disputedTransactions: number | null;
    totalVolume: number;
    escrowBalance: number | null;
  };
  security: {
    fraudAlerts: number | null;
    suspiciousActivities: number | null;
    blockedUsers: number;
    securityIncidents: number | null;
  };
}

export interface AdminAnalytics {
  revenue: {
    total: number;
    daily: number;
    weekly: number;
    monthly: number;
    growth: number;
  };
  users: {
    total: number;
    active: number;
    new: number;
    retention: number;
  };
  transactions: {
    total: number;
    successful: number;
    failed: number;
    averageValue: number;
  };
}

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'CONSUMER' | 'MERCHANT' | 'DRIVER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  kycStatus: 'INCOMPLETE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  lastActive: string;
}

class AdminService {
  private async getAdminToken(): Promise<string | null> {
    return authService.getToken();
  }

  async getUsers(): Promise<ApiResponse<{ users: AdminUser[] }>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.get<{ users: AdminUser[] }>(API_ENDPOINTS.ADMIN.USERS.LIST, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Get admin users error:', error);
      return { success: false, error: 'Failed to fetch users' };
    }
  }

  // Get system metrics
  async getSystemMetrics(): Promise<ApiResponse<SystemMetrics>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.get<SystemMetrics>(API_ENDPOINTS.ADMIN.SYSTEM_METRICS.OVERVIEW, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Get system metrics error:', error);
      return { success: false, error: 'Failed to fetch system metrics' };
    }
  }

  // Get analytics data
  async getAnalytics(timeframe: 'day' | 'week' | 'month' | 'year'): Promise<ApiResponse<AdminAnalytics>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.get<AdminAnalytics>(`${API_ENDPOINTS.ADMIN.ANALYTICS}?timeframe=${timeframe}`, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Get analytics error:', error);
      return { success: false, error: 'Failed to fetch analytics' };
    }
  }

  // Send platform-wide announcement
  async sendAnnouncement(data: {
    title: string;
    message: string;
    targetAudience: 'all' | 'consumers' | 'merchants' | 'drivers';
    priority: 'low' | 'medium' | 'high';
  }): Promise<ApiResponse<{ sent: number }>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.post<{ sent: number }>(API_ENDPOINTS.ADMIN.ANNOUNCEMENTS, data, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Send announcement error:', error);
      return { success: false, error: 'Failed to send announcement' };
    }
  }

  // Toggle maintenance mode
  async setMaintenanceMode(enabled: boolean, message?: string): Promise<ApiResponse<{ status: string }>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.post<{ status: string }>(API_ENDPOINTS.ADMIN.MAINTENANCE, {
        enabled,
        message
      }, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Set maintenance mode error:', error);
      return { success: false, error: 'Failed to set maintenance mode' };
    }
  }

  // Export reports
  async exportReport(type: 'transactions' | 'users' | 'analytics', format: 'csv' | 'pdf'): Promise<ApiResponse<{ downloadUrl: string }>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.post<{ downloadUrl: string }>(API_ENDPOINTS.ADMIN.REPORTS.EXPORT, {
        type,
        format
      }, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Export report error:', error);
      return { success: false, error: 'Failed to export report' };
    }
  }

  // Block/Unblock user
  async toggleUserBlock(userId: string, blocked: boolean, reason?: string): Promise<ApiResponse<{ status: string }>> {
    const token = await this.getAdminToken();
    if (!token) {
      return { success: false, error: 'Admin authentication required' };
    }

    try {
      return await apiClient.post<{ status: string }>(API_ENDPOINTS.ADMIN.USERS.ACTION, {
        userId,
        action: blocked ? 'suspend' : 'activate',
        reason
      }, {
        Authorization: `Bearer ${token}`,
      });
    } catch (error) {
      console.error('Toggle user block error:', error);
      return { success: false, error: 'Failed to toggle user block status' };
    }
  }
}

export const adminService = new AdminService();