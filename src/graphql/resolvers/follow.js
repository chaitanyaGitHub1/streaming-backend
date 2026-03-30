const Follow = require('../../models/mongodb/Follow');
const User = require('../../models/mongodb/User');
const { sendFollowNotification } = require('../../services/notificationService');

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
    coins: user.coins,
    stats: user.stats,
    createdAt: user.createdAt.toISOString(),
  };
}

module.exports = {
  Query: {
    async getFollowers(_, { userId, limit = 20, offset = 0 }) {
      const follows = await Follow.find({ following: userId })
        .skip(offset)
        .limit(limit)
        .populate('follower');
      return follows.map((f) => formatUser(f.follower));
    },

    async getFollowing(_, { userId, limit = 20, offset = 0 }) {
      const follows = await Follow.find({ follower: userId })
        .skip(offset)
        .limit(limit)
        .populate('following');
      return follows.map((f) => formatUser(f.following));
    },

    async isFollowing(_, { userId }, context) {
      requireAuth(context);
      const follow = await Follow.findOne({
        follower: context.user.userId,
        following: userId,
      });
      return !!follow;
    },
  },

  Mutation: {
    async followUser(_, { userId }, context) {
      requireAuth(context);
      if (context.user.userId === userId) throw new Error('Cannot follow yourself');

      const targetUser = await User.findById(userId);
      if (!targetUser) throw new Error('User not found');

      // Upsert — idempotent
      const existing = await Follow.findOne({
        follower: context.user.userId,
        following: userId,
      });
      if (!existing) {
        await Follow.create({ follower: context.user.userId, following: userId });

        // Increment follower/following counts
        await Promise.all([
          User.findByIdAndUpdate(userId, { $inc: { 'stats.followerCount': 1 } }),
          User.findByIdAndUpdate(context.user.userId, { $inc: { 'stats.followingCount': 1 } }),
        ]);

        // Push notification to the followed user
        sendFollowNotification(userId, context.user.userId).catch(console.warn);
      }

      return true;
    },

    async unfollowUser(_, { userId }, context) {
      requireAuth(context);
      const result = await Follow.findOneAndDelete({
        follower: context.user.userId,
        following: userId,
      });

      if (result) {
        await Promise.all([
          User.findByIdAndUpdate(userId, { $inc: { 'stats.followerCount': -1 } }),
          User.findByIdAndUpdate(context.user.userId, { $inc: { 'stats.followingCount': -1 } }),
        ]);
      }

      return true;
    },
  },
};
