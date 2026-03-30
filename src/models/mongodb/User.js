const mongoose = require('mongoose');
const { Schema } = mongoose;

const UserSchema = new Schema({
  auth: {
    phone: { type: String, required: true, unique: true },
    email: { type: String, unique: true, sparse: true },
    isVerified: {
      phone: { type: Boolean, default: false },
    },
    otp: {
      code: { type: String },
      expiresAt: { type: Date },
      attempts: { type: Number, default: 0 },
    },
  },
  role: {
    type: String,
    enum: ['user', 'streamer', 'admin'],
    default: 'user',
  },
  profile: {
    name: { type: String, required: true },
    username: { type: String, unique: true, sparse: true },
    avatar: { type: String, default: null },
    bio: { type: String, default: '' },
    level: { type: Number, default: 1 },
  },
  coins: {
    balance: { type: Number, default: 0 },
    totalEarned: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
  },
  stats: {
    followerCount: { type: Number, default: 0 },
    followingCount: { type: Number, default: 0 },
    totalStreamDuration: { type: Number, default: 0 }, // minutes
    totalStreams: { type: Number, default: 0 },
    totalGiftsReceived: { type: Number, default: 0 },
  },
  fcmTokens: [{ type: String, trim: true }], // Push notification tokens
  isLive: { type: Boolean, default: false },
  currentStreamId: { type: Schema.Types.ObjectId, ref: 'Stream', default: null },
}, { timestamps: true });

// Indexes
UserSchema.index({ isLive: 1, 'stats.followerCount': -1 });
UserSchema.index({ 'auth.otp.expiresAt': 1 }, { expireAfterSeconds: 0 });

UserSchema.set('toJSON', { virtuals: true });
UserSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('User', UserSchema);
