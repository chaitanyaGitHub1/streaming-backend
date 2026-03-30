const admin = require('firebase-admin');

let firebaseInitialized = false;

if (process.env.FIREBASE_ENABLED === 'true') {
  try {
    const serviceAccount = require('../../service-account.json');
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    firebaseInitialized = true;
    console.log('✅ Firebase Admin initialized');
  } catch (err) {
    console.warn('⚠️  Firebase Admin not initialized (service-account.json missing):', err.message);
  }
} else {
  console.log('ℹ️  Firebase disabled (FIREBASE_ENABLED=false)');
}

module.exports = { admin, firebaseInitialized };
