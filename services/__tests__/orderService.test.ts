import { supabase } from '../../config/supabase';
import { apiClient } from '../api';
import { orderService } from '../orderService';

jest.mock('../../config/supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

jest.mock('../api', () => ({
  apiClient: {
    get: jest.fn(),
  },
}));

jest.mock('../authService', () => ({
  authService: {},
}));

describe('OrderService driver identity', () => {
  const driverQuery = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: jest.fn(),
  };
  const orderQuery = {
    update: jest.fn(),
    eq: jest.fn(),
    is: jest.fn(),
    select: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    driverQuery.select.mockReturnValue(driverQuery);
    driverQuery.eq.mockReturnValue(driverQuery);
    driverQuery.maybeSingle.mockResolvedValue({
      data: { user_id: 'driver-user-id' },
      error: null,
    });
    orderQuery.update.mockReturnValue(orderQuery);
    orderQuery.eq.mockReturnValue(orderQuery);
    orderQuery.is.mockReturnValue(orderQuery);
    orderQuery.select.mockResolvedValue({
      data: [{ id: 'order-id' }],
      error: null,
    });
    (supabase.from as jest.Mock).mockImplementation((table: string) =>
      table === 'drivers' ? driverQuery : orderQuery
    );
    (apiClient.get as jest.Mock).mockResolvedValue({
      success: true,
      data: { id: 'driver-user-id' },
    });
  });

  it('claims an order using the driver user ID referenced by orders.driver_id', async () => {
    const result = await orderService.claimOrder('order-id');

    expect(result.success).toBe(true);
    expect(driverQuery.eq).toHaveBeenCalledWith('user_id', 'driver-user-id');
    expect(orderQuery.update).toHaveBeenCalledWith(
      expect.objectContaining({ driver_id: 'driver-user-id' })
    );
  });
});
