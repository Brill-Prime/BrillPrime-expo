jest.mock('../api', () => ({
  apiClient: {
    post: jest.fn(),
  },
}));

import { apiClient } from '../api';
import { paymentService } from '../paymentService';

describe('paymentService payment-method safety', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not send card or bank details until provider tokenization is configured', async () => {
    const result = await paymentService.addPaymentMethod({
      type: 'BANK_TRANSFER',
      accountNumber: '0123456789',
      accountName: 'Test Account',
      bankCode: '044',
    });

    expect(result).toEqual({
      success: false,
      error: 'Secure payment-provider tokenization is not configured. No payment details were sent.',
    });
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
