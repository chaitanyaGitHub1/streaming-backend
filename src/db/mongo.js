const mongoose = require('mongoose');
require('dotenv').config();

async function connectMongo() {
  const primaryUri = process.env.MONGODB_URI;
  const fallbackUri = process.env.MONGODB_URI_FALLBACK;

  try {
    await mongoose.connect(primaryUri);
    console.log('✅ MongoDB connected');
  } catch (error) {
    const isSrvDnsError = error?.code === 'ENOTFOUND' && primaryUri?.startsWith('mongodb+srv://');

    if (isSrvDnsError && fallbackUri) {
      console.warn('⚠️ MongoDB SRV host not found. Retrying with MONGODB_URI_FALLBACK...');
      try {
        await mongoose.connect(fallbackUri);
        console.log('✅ MongoDB connected via fallback URI');
        return;
      } catch (fallbackError) {
        console.error('❌ MongoDB fallback connection error:', fallbackError);
      }
    }

    console.error('❌ MongoDB connection error:', error);
    if (isSrvDnsError) {
      console.error(
        'Hint: use the exact Atlas connection string from MongoDB Atlas Connect and whitelist this IP.'
      );
    }
    process.exit(1);
  }
}

module.exports = { connectMongo };
