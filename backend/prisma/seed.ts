import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedMenuItem {
  id: string;
  name: string;
  category: 'Chai' | 'Coffee' | 'Snacks' | 'Cold Drinks';
  description: string;
  price: number; // in paise
  imageUrl: string | null;
  isAvailable: boolean;
}

const MENU_ITEMS: SeedMenuItem[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Kulhad Chai',
    category: 'Chai',
    description: 'Slow-brewed Assam tea served hot in an earthy clay kulhad.',
    price: 4000, // ₹40
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Adrak Chai',
    category: 'Chai',
    description: 'Crushed fresh ginger simmered with milk, cardamom, and strong tea.',
    price: 3500, // ₹35
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    name: 'Masala Chai',
    category: 'Chai',
    description: 'House spice blend of cardamom, cinnamon, cloves, and black pepper.',
    price: 4500, // ₹45
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    name: 'Filter Coffee',
    category: 'Coffee',
    description: 'South Indian style decoction brewed with frothy hot milk.',
    price: 6000, // ₹60
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    name: 'Cold Coffee',
    category: 'Coffee',
    description: 'Chilled espresso blended with creamy milk and cocoa drizzle.',
    price: 11000, // ₹110
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    name: 'Bun Maska',
    category: 'Snacks',
    description: 'Soft toasted sweet bun slathered generously with whipped butter.',
    price: 5000, // ₹50
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111107',
    name: 'Masala Maggi',
    category: 'Snacks',
    description: 'Classic cafe-style soupy noodles tossed with veggies and butter.',
    price: 7000, // ₹70
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111108',
    name: 'Punjabi Samosa (2 pcs)',
    category: 'Snacks',
    description: 'Crisp golden pastry stuffed with spiced potatoes and green peas.',
    price: 5000, // ₹50
    imageUrl: null,
    isAvailable: true,
  },
  {
    id: '11111111-1111-4111-8111-111111111109',
    name: 'Bombay Cheese Grill',
    category: 'Snacks',
    description: 'Mint chutney, spiced potato, capsicum, and melted cheese toastie.',
    price: 12000, // ₹120
    imageUrl: null,
    isAvailable: false, // Intentionally seeded out-of-stock to verify disabled UI state
  },
  {
    id: '11111111-1111-4111-8111-111111111110',
    name: 'Fresh Lime Soda',
    category: 'Cold Drinks',
    description: 'Chilled sparkling soda with fresh lime juice and a hint of mint.',
    price: 6000, // ₹60
    imageUrl: null,
    isAvailable: true,
  },
];

async function main() {
  console.log('Seeding cafe tables (1st Floor, Tables 1-15)...');
  for (let tableNumber = 1; tableNumber <= 15; tableNumber++) {
    await prisma.table.upsert({
      where: { tableNumber },
      update: {
        floor: '1st Floor',
        isActive: true,
      },
      create: {
        tableNumber,
        floor: '1st Floor',
        isActive: true,
      },
    });
  }

  console.log('Seeding 10 cafe menu items...');
  for (const item of MENU_ITEMS) {
    await prisma.menuItem.upsert({
      where: { id: item.id },
      update: {
        name: item.name,
        category: item.category,
        description: item.description,
        price: item.price,
        imageUrl: item.imageUrl,
        isAvailable: item.isAvailable,
      },
      create: item,
    });
  }

  console.log('Seed completed: 15 tables and 10 menu items ready.');
}

main()
  .catch((error) => {
    console.error('Error seeding database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
