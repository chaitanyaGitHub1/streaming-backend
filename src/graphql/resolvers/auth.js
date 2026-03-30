const User = require('../../models/mongodb/User');
const jwt = require('jsonwebtoken');
const { sendOTP } = require('../../services/smsService');

function formatUser(user) {
  return {
    id: user._id.toString(),
    phone: user.auth.phone,
    role: user.role,
    name: user.profile.name,
    username: user.profile.username || null,
    avatar: user.profile.avatar || null,
    bio: user.profile.bio || '',
    level: user.profile.level,
    isLive: user.isLive,
    coins: {
      balance: user.coins.balance,
      totalEarned: user.coins.totalEarned,
      totalSpent: user.coins.totalSpent,
    },
    stats: {
      followerCount: user.stats.followerCount,
      followingCount: user.stats.followingCount,
      totalStreams: user.stats.totalStreams,
      totalGiftsReceived: user.stats.totalGiftsReceived,
    },
    createdAt: user.createdAt.toISOString(),
  };
}

module.exports = {
  Mutation: {
    async requestOtp(_, { phone }) {
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 min

      let user = await User.findOne({ 'auth.phone': phone });
      if (!user) {
        user = await User.create({
          auth: {
            phone,
            otp: { code: otpCode, expiresAt, attempts: 0 },
            isVerified: { phone: false },
          },
          role: 'user',
          profile: { name: `User_${phone.slice(-4)}` },
          coins: { balance: 100, totalEarned: 100, totalSpent: 0 }, // welcome coins
        });
      } else {
        user.auth.otp = { code: otpCode, expiresAt, attempts: 0 };
        await user.save();
      }

      // Send OTP via SMS (falls back to console in dev)
      await sendOTP(phone, otpCode);
      return true;
    },

    async verifyOtp(_, { phone, otp }) {
      const user = await User.findOne({ 'auth.phone': phone });
      if (!user) throw new Error('User not found');
      if (user.auth.otp?.code !== otp) throw new Error('Invalid OTP');
      if (user.auth.otp.expiresAt < new Date()) throw new Error('OTP expired');

      user.auth.isVerified.phone = true;
      user.auth.otp = {};
      await user.save();

      const token = jwt.sign(
        { userId: user._id.toString(), phone: user.auth.phone, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );

      return { token, userId: user._id.toString(), user: formatUser(user) };
    },
  },
  Query: {},
};
