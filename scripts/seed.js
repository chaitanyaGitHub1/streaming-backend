require('dotenv').config();
const { connectMongo } = require('../src/db/mongo');
const Gift = require('../src/models/mongodb/Gift');

const GIFT_CATALOG = [
  { name: 'Heart',      emoji: '❤️',  coinCost: 1,    animationType: 'simple',     displayOrder: 1 },
  { name: 'Rose',       emoji: '🌹',  coinCost: 5,    animationType: 'simple',     displayOrder: 2 },
  { name: 'Lollipop',   emoji: '🍭',  coinCost: 10,   animationType: 'sparkle',    displayOrder: 3 },
  { name: 'Ice Cream',  emoji: '🍦',  coinCost: 20,   animationType: 'sparkle',    displayOrder: 4 },
  { name: 'Teddy Bear', emoji: '🧸',  coinCost: 50,   animationType: 'sparkle',    displayOrder: 5 },
  { name: 'Bouquet',    emoji: '💐',  coinCost: 99,   animationType: 'sparkle',    displayOrder: 6 },
  { name: 'Rocket',     emoji: '🚀',  coinCost: 199,  animationType: 'explosion',  displayOrder: 7 },
  { name: 'Diamond',    emoji: '💎',  coinCost: 499,  animationType: 'explosion',  displayOrder: 8 },
  { name: 'Crown',      emoji: '👑',  coinCost: 999,  animationType: 'fullscreen', displayOrder: 9 },
  { name: 'Yacht',      emoji: '🛥️', coinCost: 1999, animationType: 'fullscreen', displayOrder: 10 },
];

async function seed() {
  await connectMongo();
  console.log('🌱 Seeding gift catalog...');

  await Gift.deleteMany({});
  const created = await Gift.insertMany(GIFT_CATALOG);
  console.log(`✅ Inserted ${created.length} gifts:`);
  created.forEach((g) => console.log(`   ${g.emoji} ${g.name} — ${g.coinCost} coins`));

  console.log('\n✅ Seeding complete!');
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
