jest.mock('../api', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

jest.mock('../authService', () => ({
  authService: {
    getToken: jest.fn().mockResolvedValue('firebase-id-token'),
  },
}));

import { apiClient } from '../api';
import { adminService } from '../adminService';

describe('adminService endpoint contracts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads system metrics from the supported admin Edge Function route', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ success: true, data: {} });

    await adminService.getSystemMetrics();

    expect(apiClient.get).toHaveBeenCalledWith(
      '/functions/v1/admin/system-metrics',
      { Authorization: 'Bearer firebase-id-token' },
    );
  });

  it('loads admin users from the admin-only Edge Function route', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ success: true, data: { users: [] } });

    await adminService.getUsers();

    expect(apiClient.get).toHaveBeenCalledWith(
      '/functions/v1/admin/users',
      { Authorization: 'Bearer firebase-id-token' },
    );
  });

  it('maps user blocking to the supported activate/suspend action contract', async () => {
    (apiClient.post as jest.Mock).mockResolvedValue({ success: true, data: { status: 'SUSPENDED' } });

    await adminService.toggleUserBlock('user-1', true, 'Policy violation');

    expect(apiClient.post).toHaveBeenCalledWith(
      '/functions/v1/admin/users/action',
      { userId: 'user-1', action: 'suspend', reason: 'Policy violation' },
      { Authorization: 'Bearer firebase-id-token' },
    );
  });
});
