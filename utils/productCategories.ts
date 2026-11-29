export interface ProductCategory {
  key: string;
  name: string;
  icon: string;
  productCount: number;
}

const CATEGORY_ALIASES: Record<string, string> = {
  food_and_beverages: 'food',
  food_beverages: 'food',
  fuel_and_energy: 'fuel',
  supermarket_convenience_store: 'groceries',
  medical_and_health: 'medicine',
  apparel_and_clothing: 'clothing',
  beauty_cosmetics_and_personal_care: 'health_beauty',
  shopping_and_retail: 'retail',
};

const CATEGORY_PRESENTATION: Record<string, { name: string; icon: string }> = {
  fuel: { name: 'Fuel & Energy', icon: 'car-outline' },
  groceries: { name: 'Groceries', icon: 'storefront-outline' },
  food: { name: 'Food & Beverages', icon: 'restaurant-outline' },
  furniture: { name: 'Furniture', icon: 'home-outline' },
  medicine: { name: 'Medical & Health', icon: 'medical-outline' },
  electronics: { name: 'Electronics', icon: 'phone-portrait-outline' },
  clothing: { name: 'Clothing & Fashion', icon: 'shirt-outline' },
  home_garden: { name: 'Home & Garden', icon: 'leaf-outline' },
  sports: { name: 'Sports & Recreation', icon: 'football-outline' },
  books: { name: 'Books & Media', icon: 'book-outline' },
  automotive: { name: 'Automotive', icon: 'car-outline' },
  health_beauty: { name: 'Health & Beauty', icon: 'heart-outline' },
  toys: { name: 'Toys & Games', icon: 'game-controller-outline' },
  office: { name: 'Office Supplies', icon: 'briefcase-outline' },
  art_crafts: { name: 'Art & Crafts', icon: 'color-palette-outline' },
  pet_supplies: { name: 'Pet Supplies', icon: 'paw-outline' },
  travel: { name: 'Travel & Luggage', icon: 'airplane-outline' },
  music: { name: 'Musical Instruments', icon: 'musical-notes-outline' },
  industrial: { name: 'Industrial', icon: 'construct-outline' },
  services: { name: 'Services', icon: 'build-outline' },
  other: { name: 'Other', icon: 'pricetag-outline' },
};

export function normalizeCategoryValue(value: unknown): string {
  if (typeof value !== 'string') return '';

  const slug = value
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return CATEGORY_ALIASES[slug] || slug;
}

function formatCategoryName(categoryKey: string): string {
  return categoryKey
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function buildProductCategories(
  products: readonly { category?: unknown }[],
): ProductCategory[] {
  const counts = new Map<string, number>();

  for (const product of products) {
    const key = normalizeCategoryValue(product.category);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }

  return Array.from(counts, ([key, productCount]) => {
    const presentation = CATEGORY_PRESENTATION[key];
    return {
      key,
      name: presentation?.name || formatCategoryName(key),
      icon: presentation?.icon || 'pricetag-outline',
      productCount,
    };
  }).sort((left, right) => left.name.localeCompare(right.name));
}

export function filterProductsByCategory<T extends { category?: unknown }>(
  products: readonly T[],
  selectedCategory: string | null,
): T[] {
  return products.filter((product) =>
    !selectedCategory || normalizeCategoryValue(product.category) === selectedCategory
  );
}
