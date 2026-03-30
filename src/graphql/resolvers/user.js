const User = require('../../models/mongodb/User');
const { getPresignedUploadUrl } = require('../../services/fileUploadService');
const { addCoins } = require('../../services/coinService');

function requireAuth(context) {
  if (!context.user) throw new Error('Authentication required');
}

function formatUser(user) {
  return {
    id: user._id.toString(),
    phone: user.auth?.phone,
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
  Query: {
    async getMe(_, __, context) {
      requireAuth(context);
      const user = await User.findById(context.user.userId);
      if (!user) throw new Error('User not found');
      return formatUser(user);
    },

    async getUser(_, { userId }) {
      const user = await User.findById(userId);
      if (!user) throw new Error('User not found');
      return formatUser(user);
    },

    async searchUsers(_, { query, limit = 20 }) {
      const regex = new RegExp(query, 'i');
      const users = await User.find({
        $or: [{ 'profile.name': regex }, { 'profile.username': regex }],
      }).limit(limit);
      return users.map(formatUser);
    },

    async getTopStreamers(_, { limit = 10 }) {
      const users = await User.find({ isLive: true })
        .sort({ 'stats.followerCount': -1 })
        .limit(limit);
      return users.map(formatUser);
    },

    async getCoinBalance(_, __, context) {
      requireAuth(context);
      const user = await User.findById(context.user.userId).select('coins');
      if (!user) throw new Error('User not found');
      return {
        balance: user.coins.balance,
        totalEarned: user.coins.totalEarned,
        totalSpent: user.coins.totalSpent,
      };
    },
  },

  Mutation: {
    async updateProfile(_, { name, username, bio }, context) {
      requireAuth(context);
      const user = await User.findById(context.user.userId);
      if (!user) throw new Error('User not found');

      if (name) user.profile.name = name;
      if (username) {
        const existing = await User.findOne({ 'profile.username': username });
        if (existing && existing._id.toString() !== user._id.toString()) {
          throw new Error('Username is already taken');
        }
        user.profile.username = username;
      }
      if (bio !== undefined) user.profile.bio = bio;
      user.updatedAt = new Date();
      await user.save();
      return formatUser(user);
    },

    async updateAvatar(_, { fileName, fileType }, context) {
      requireAuth(context);
      const key = `avatars/${context.user.userId}/${fileName}`;
      const url = await getPresignedUploadUrl(key, fileType);
      // Update avatar URL in profile after upload
      await User.findByIdAndUpdate(context.user.userId, {
        'profile.avatar': `https://${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`,
      });
      return { url, key };
    },

    async addCoins(_, { amount }, context) {
      requireAuth(context);
      if (amount <= 0) throw new Error('Amount must be positive');
      const coins = await addCoins(context.user.userId, amount, 'coin_purchase');
      return coins;
    },
  },
};
