import { supabase } from '../../config/supabase';
import { apiClient } from '../api';
import { orderService } from '../orderService';

jest.mock('../../config/supabase', () => ({
  supabase: {
    from: jest.fn(),
    channel: jest.fn(),
    removeChannel: jest.fn(),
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
  const realtimeChannel = {
    on: jest.fn(),
    subscribe: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    realtimeChannel.on.mockReturnValue(realtimeChannel);
    realtimeChannel.subscribe.mockReturnValue(realtimeChannel);
    (supabase.channel as jest.Mock).mockReturnValue(realtimeChannel);
    (supabase.removeChannel as jest.Mock).mockResolvedValue('ok');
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

  it('shares one realtime channel for overlapping user-order subscriptions', async () => {
    const firstListener = jest.fn();
    const secondListener = jest.fn();
    const [unsubscribeFirst, unsubscribeSecond] = await Promise.all([
      orderService.subscribeToUserOrders(firstListener),
      orderService.subscribeToUserOrders(secondListener),
    ]);

    expect(supabase.channel).toHaveBeenCalledTimes(1);
    expect(realtimeChannel.on).toHaveBeenCalledTimes(1);
    expect(realtimeChannel.on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders', filter: 'user_id=eq.driver-user-id' },
      expect.any(Function)
    );

    const dispatch = realtimeChannel.on.mock.calls[0][2] as () => void;
    dispatch();
    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).toHaveBeenCalledTimes(1);

    unsubscribeFirst();
    expect(supabase.removeChannel).not.toHaveBeenCalled();
    unsubscribeSecond();
    expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
  });
});
