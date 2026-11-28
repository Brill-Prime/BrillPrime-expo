jest.mock('../api', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    multiSet: jest.fn(),
    multiRemove: jest.fn(),
  },
}));

jest.mock('../../config/firebase', () => ({
  auth: {
    currentUser: {
      getIdToken: jest.fn(),
    },
  },
}));

jest.mock('../authService', () => ({
  authService: {
    getToken: jest.fn(),
  },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../../config/firebase';
import { apiClient } from '../api';
import { cartService } from '../cartService';

describe('cartService API routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auth.currentUser?.getIdToken as jest.Mock).mockResolvedValue('firebase-token');
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.multiSet as jest.Mock).mockResolvedValue(undefined);
    (AsyncStorage.multiRemove as jest.Mock).mockResolvedValue(undefined);
    (apiClient.get as jest.Mock).mockResolvedValue({ success: true, data: { data: [] } });
    (apiClient.post as jest.Mock).mockResolvedValue({ success: true, data: {} });
    (apiClient.put as jest.Mock).mockResolvedValue({ success: true, data: {} });
    (apiClient.delete as jest.Mock).mockResolvedValue({ success: true, data: {} });
  });

  it('uses the deployed cart Edge Function slugs for read and add', async () => {
    await cartService.getCartItems();
    await cartService.addToCart({
      id: 'item-1',
      commodityId: 'product-1',
      commodityName: 'Rice',
      merchantId: 'merchant-1',
      merchantName: 'Shop',
      price: 10,
      quantity: 2,
      unit: 'kg',
    });

    expect(apiClient.get).toHaveBeenCalledWith('/functions/v1/cart-get');
    expect(apiClient.post).toHaveBeenCalledWith('/functions/v1/cart-add', {
      productId: 'product-1',
      quantity: 2,
    });
  });

  it('encodes item IDs and routes update, remove, and clear to their function slugs', async () => {
    await cartService.updateQuantity('cart item/1', 3);
    await cartService.removeFromCart('cart item/1');
    await cartService.clearCart();

    expect(apiClient.put).toHaveBeenCalledWith(
      '/functions/v1/cart-update/cart%20item%2F1',
      { quantity: 3 },
    );
    expect(apiClient.delete).toHaveBeenCalledWith('/functions/v1/cart-delete/cart%20item%2F1');
    expect(apiClient.delete).toHaveBeenCalledWith('/functions/v1/cart-delete');
  });
});
