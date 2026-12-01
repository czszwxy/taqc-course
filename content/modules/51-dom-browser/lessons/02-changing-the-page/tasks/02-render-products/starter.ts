interface Product {
  id: string;
  name: string;
  price: number;
  inStock: boolean;
}

const products: Product[] = [
  { id: 'p04', name: 'Кабель USB-C <1 м>', price: 249, inStock: true },
  { id: 'p01', name: 'Бездротова мишка M2', price: 499, inStock: true },
  { id: 'p02', name: 'Ігрова мишка X7', price: 1299, inStock: false },
  { id: 'p03', name: 'Механічна клавіатура K8', price: 2199, inStock: true },
  { id: 'p14', name: 'Чохол & скло для Phone S10', price: 399, inStock: true },
];

// твій код тут: для кожного товару — копія #product-card у #product-list
