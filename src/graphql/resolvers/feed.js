const Stream = require('../../models/mongodb/Stream');
const Follow = require('../../models/mongodb/Follow');

function requireAuth(context) {
  if (!context.user) throw new Error('Authentication required');
}

async function formatStream(stream) {
  if (!stream.populated('host')) {
    await stream.populate('host');
  }
  const host = stream.host;
  return {
    id: stream._id.toString(),
    host: host
      ? {
          id: host._id.toString(),
          name: host.profile?.name,
          username: host.profile?.username || null,
          avatar: host.profile?.avatar || null,
          role: host.role,
          level: host.profile?.level || 1,
          isLive: host.isLive,
          coins: host.coins || { balance: 0, totalEarned: 0, totalSpent: 0 },
          stats: host.stats || { followerCount: 0, followingCount: 0, totalStreams: 0, totalGiftsReceived: 0 },
          createdAt: host.createdAt?.toISOString() || new Date().toISOString(),
        }
      : null,
    title: stream.title,
    description: stream.description || '',
    thumbnail: stream.thumbnail || null,
    category: stream.category,
    status: stream.status,
    streamKey: stream.streamKey,
    viewerCount: stream.viewerCount,
    peakViewers: stream.peakViewers,
    totalGiftsReceived: stream.totalGiftsReceived,
    totalGiftCount: stream.totalGiftCount,
    chatEnabled: stream.chatEnabled,
    startedAt: stream.startedAt.toISOString(),
    endedAt: stream.endedAt ? stream.endedAt.toISOString() : null,
  };
}

module.exports = {
  Query: {
    /**
     * Home feed: live streams from followed streamers first, then trending fill.
     */
    async getHomeFeed(_, { limit = 20, offset = 0 }, context) {
      requireAuth(context);

      // Get IDs of users the current user follows
      const follows = await Follow.find({ follower: context.user.userId }).select('following');
      const followingIds = follows.map((f) => f.following);

      // Live streams from followed streamers
      const followedStreams = await Stream.find({
        host: { $in: followingIds },
        status: 'live',
      })
        .sort({ viewerCount: -1, startedAt: -1 })
        .limit(limit)
        .populate('host');

      // Fill remaining slots with trending
      const remaining = limit - followedStreams.length;
      const followedStreamIds = followedStreams.map((s) => s._id);
      const trendingStreams = remaining > 0
        ? await Stream.find({
            status: 'live',
            _id: { $nin: followedStreamIds },
          })
            .sort({ viewerCount: -1 })
            .skip(offset)
            .limit(remaining)
            .populate('host')
        : [];

      const allStreams = [...followedStreams, ...trendingStreams];
      return Promise.all(allStreams.map(formatStream));
    },

    /**
     * Discover feed: trending streams by category.
     */
    async getDiscoverFeed(_, { category, limit = 20, offset = 0 }) {
      const filter = { status: 'live' };
      if (category) filter.category = category;
      const streams = await Stream.find(filter)
        .sort({ viewerCount: -1, startedAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('host');
      return Promise.all(streams.map(formatStream));
    },
  },
};
