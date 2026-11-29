import {
  buildProductCategories,
  filterProductsByCategory,
  normalizeCategoryValue,
} from '../productCategories';

describe('product categories', () => {
  it('derives distinct categories and product counts from catalog data', () => {
    const categories = buildProductCategories([
      { category: 'fuel' },
      { category: 'food' },
      { category: 'food_beverages' },
      { category: 'fuel' },
      { category: '  ' },
      { category: null },
      {},
    ]);

    expect(categories).toEqual([
      { key: 'food', name: 'Food & Beverages', icon: 'restaurant-outline', productCount: 2 },
      { key: 'fuel', name: 'Fuel & Energy', icon: 'car-outline', productCount: 2 },
    ]);
  });

  it('normalizes labels and legacy values to the same category key', () => {
    expect(normalizeCategoryValue(' Food & Beverages ')).toBe('food');
    expect(normalizeCategoryValue('food_beverages')).toBe('food');
    expect(normalizeCategoryValue('  ')).toBe('');
    expect(normalizeCategoryValue(null)).toBe('');
  });

  it('filters products by normalized category values', () => {
    const products = [
      { id: 'food', category: 'food' },
      { id: 'legacy-food', category: 'food_beverages' },
      { id: 'fuel', category: 'fuel' },
      { id: 'uncategorized' },
    ];

    expect(filterProductsByCategory(products, 'food').map(({ id }) => id)).toEqual([
      'food',
      'legacy-food',
    ]);
    expect(filterProductsByCategory(products, null)).toEqual(products);
  });

  it('creates readable labels for categories not in the presentation map', () => {
    expect(buildProductCategories([{ category: 'local-services' }])).toEqual([
      { key: 'local_services', name: 'Local Services', icon: 'pricetag-outline', productCount: 1 },
    ]);
  });
});
