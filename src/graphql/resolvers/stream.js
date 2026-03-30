const { v4: uuidv4 } = require('uuid');
const Stream = require('../../models/mongodb/Stream');
const User = require('../../models/mongodb/User');
const { pubsub, EVENTS } = require('../../utils/pubsub');
const { getPresignedUploadUrl } = require('../../services/fileUploadService');
const { sendGoLiveNotification } = require('../../services/notificationService');
const {
  generateStreamToken,
  generateViewerToken,
  deleteRoom,
  LIVEKIT_URL,
} = require('../../services/streamService');

function requireAuth(context) {
  if (!context.user) throw new Error('Authentication required');
}

async function formatStream(stream, options = {}) {
  const { liveKitToken = null } = options;
  if (!stream.populated('host')) {
    await stream.populate('host');
  }
  return {
    id: stream._id.toString(),
    host: stream.host
      ? {
          id: stream.host._id.toString(),
          name: stream.host.profile?.name,
          username: stream.host.profile?.username || null,
          avatar: stream.host.profile?.avatar || null,
          role: stream.host.role,
          level: stream.host.profile?.level || 1,
          isLive: stream.host.isLive,
          coins: stream.host.coins || { balance: 0, totalEarned: 0, totalSpent: 0 },
          stats: stream.host.stats || { followerCount: 0, followingCount: 0, totalStreams: 0, totalGiftsReceived: 0 },
          createdAt: stream.host.createdAt?.toISOString() || new Date().toISOString(),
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
    liveKitUrl: LIVEKIT_URL || null,
    liveKitToken,
  };
}

module.exports = {
  Query: {
    async getStream(_, { streamId }) {
      const stream = await Stream.findById(streamId).populate('host');
      if (!stream) throw new Error('Stream not found');
      return formatStream(stream);
    },

    async getLiveStreams(_, { category, limit = 20, offset = 0 }) {
      const filter = { status: 'live' };
      if (category) filter.category = category;
      const streams = await Stream.find(filter)
        .sort({ viewerCount: -1, startedAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('host');
      return Promise.all(streams.map(formatStream));
    },

    async getTrendingStreams(_, { limit = 10 }) {
      const streams = await Stream.find({ status: 'live' })
        .sort({ viewerCount: -1 })
        .limit(limit)
        .populate('host');
      return Promise.all(streams.map(formatStream));
    },

    async getMyStreams(_, __, context) {
      requireAuth(context);
      const streams = await Stream.find({ host: context.user.userId })
        .sort({ startedAt: -1 })
        .populate('host');
      return Promise.all(streams.map(formatStream));
    },
  },

  Mutation: {
    async startDemoStream(_, { title, category = 'other' }) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('startDemoStream is disabled in production');
      }

      const demoPhone = '9000000000';
      let demoUser = await User.findOne({ 'auth.phone': demoPhone });
      if (!demoUser) {
        demoUser = await User.create({
          auth: {
            phone: demoPhone,
            isVerified: { phone: true },
          },
          role: 'streamer',
          profile: {
            name: 'Demo Streamer',
            username: 'demo_streamer',
          },
          coins: { balance: 0, totalEarned: 0, totalSpent: 0 },
        });
      }

      await Stream.updateMany(
        { host: demoUser._id, status: 'live' },
        { status: 'ended', endedAt: new Date() }
      );

      const stream = await Stream.create({
        host: demoUser._id,
        title,
        description: 'Demo stream started from mobile app',
        category,
        streamKey: uuidv4(),
        status: 'live',
      });

      const hostToken = await generateStreamToken(demoUser._id.toString(), stream.streamKey);

      await User.findByIdAndUpdate(demoUser._id, {
        isLive: true,
        currentStreamId: stream._id,
        role: 'streamer',
        $inc: { 'stats.totalStreams': 1 },
      });

      await stream.populate('host');
      return formatStream(stream, { liveKitToken: hostToken });
    },

    async joinDemoStream(_, { streamId, viewerId }) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('joinDemoStream is disabled in production');
      }

      const stream = await Stream.findByIdAndUpdate(
        streamId,
        { $inc: { viewerCount: 1 } },
        { new: true }
      ).populate('host');

      if (!stream || stream.status !== 'live') {
        throw new Error('Stream is not live');
      }

      if (stream.viewerCount > stream.peakViewers) {
        stream.peakViewers = stream.viewerCount;
        await stream.save();
      }

      pubsub.publish(EVENTS.VIEWER_COUNT_UPDATED(streamId), {
        onViewerCountUpdated: stream.viewerCount,
      });

      const demoViewerIdentity = viewerId || `demo-viewer-${uuidv4()}`;
      const viewerToken = await generateViewerToken(demoViewerIdentity, stream.streamKey);
      return formatStream(stream, { liveKitToken: viewerToken });
    },

    async leaveDemoStream(_, { streamId }) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('leaveDemoStream is disabled in production');
      }

      const stream = await Stream.findByIdAndUpdate(
        streamId,
        { $inc: { viewerCount: -1 } },
        { new: true }
      );

      if (stream) {
        const updated = Math.max(0, stream.viewerCount);
        await Stream.findByIdAndUpdate(streamId, { viewerCount: updated });
        pubsub.publish(EVENTS.VIEWER_COUNT_UPDATED(streamId), {
          onViewerCountUpdated: updated,
        });
      }

      return true;
    },

    async endDemoStream(_, { streamId }) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('endDemoStream is disabled in production');
      }

      const demoPhone = '9000000000';
      const demoUser = await User.findOne({ 'auth.phone': demoPhone });
      if (!demoUser) {
        throw new Error('Demo user not found');
      }

      const stream = await Stream.findById(streamId);
      if (!stream) throw new Error('Stream not found');
      if (stream.host.toString() !== demoUser._id.toString()) {
        throw new Error('Not a demo stream');
      }

      stream.status = 'ended';
      stream.endedAt = new Date();
      await stream.save();

      await User.findByIdAndUpdate(demoUser._id, {
        isLive: false,
        currentStreamId: null,
      });

      await deleteRoom(stream.streamKey).catch(() => {});
      await stream.populate('host');
      return formatStream(stream);
    },

    async startStream(_, { title, description, category = 'other' }, context) {
      requireAuth(context);

      // End any existing live stream
      await Stream.updateMany(
        { host: context.user.userId, status: 'live' },
        { status: 'ended', endedAt: new Date() }
      );

      const streamKey = uuidv4();
      const hostToken = await generateStreamToken(context.user.userId, streamKey);

      const stream = await Stream.create({
        host: context.user.userId,
        title,
        description: description || '',
        category,
        streamKey,
        status: 'live',
      });

      // Mark user as live
      await User.findByIdAndUpdate(context.user.userId, {
        isLive: true,
        currentStreamId: stream._id,
        $inc: { 'stats.totalStreams': 1 },
        role: 'streamer',
      });

      await stream.populate('host');

      // Notify followers that this streamer went live
      sendGoLiveNotification(context.user.userId, title).catch(console.warn);

      // Publish for feed subscriptions
      pubsub.publish(EVENTS.STREAM_STARTED, { streamStarted: await formatStream(stream) });

      return formatStream(stream, { liveKitToken: hostToken });
    },

    async endStream(_, { streamId }, context) {
      requireAuth(context);
      const stream = await Stream.findById(streamId);
      if (!stream) throw new Error('Stream not found');
      if (stream.host.toString() !== context.user.userId) {
        throw new Error('Not authorized to end this stream');
      }

      stream.status = 'ended';
      stream.endedAt = new Date();
      await stream.save();

      await deleteRoom(stream.streamKey);

      // Calculate duration and update user
      const durationMs = stream.endedAt - stream.startedAt;
      const durationMin = Math.floor(durationMs / 60000);
      await User.findByIdAndUpdate(context.user.userId, {
        isLive: false,
        currentStreamId: null,
        $inc: { 'stats.totalStreamDuration': durationMin },
      });

      await stream.populate('host');
      return formatStream(stream);
    },

    async updateStreamThumbnail(_, { streamId, fileName, fileType }, context) {
      requireAuth(context);
      const stream = await Stream.findById(streamId);
      if (!stream || stream.host.toString() !== context.user.userId) {
        throw new Error('Not authorized');
      }
      const key = `thumbnails/${streamId}/${fileName}`;
      const url = await getPresignedUploadUrl(key, fileType);
      await Stream.findByIdAndUpdate(streamId, {
        thumbnail: `https://${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`,
      });
      return { url, key };
    },

    async joinStream(_, { streamId }, context) {
      requireAuth(context);
      const stream = await Stream.findByIdAndUpdate(
        streamId,
        { $inc: { viewerCount: 1 } },
        { new: true }
      ).populate('host');
      if (!stream || stream.status !== 'live') throw new Error('Stream is not live');

      // Update peak viewers
      if (stream.viewerCount > stream.peakViewers) {
        stream.peakViewers = stream.viewerCount;
        await stream.save();
      }

      pubsub.publish(EVENTS.VIEWER_COUNT_UPDATED(streamId), {
        onViewerCountUpdated: stream.viewerCount,
      });

      const viewerToken = await generateViewerToken(context.user.userId, stream.streamKey);
      return formatStream(stream, { liveKitToken: viewerToken });
    },

    async leaveStream(_, { streamId }, context) {
      requireAuth(context);
      const stream = await Stream.findByIdAndUpdate(
        streamId,
        { $inc: { viewerCount: -1 } },
        { new: true }
      );
      if (stream) {
        const updated = Math.max(0, stream.viewerCount);
        await Stream.findByIdAndUpdate(streamId, { viewerCount: updated });
        pubsub.publish(EVENTS.VIEWER_COUNT_UPDATED(streamId), {
          onViewerCountUpdated: updated,
        });
      }
      return true;
    },
  },

  Subscription: {
    onViewerCountUpdated: {
      subscribe: (_, { streamId }) => pubsub.asyncIterator(EVENTS.VIEWER_COUNT_UPDATED(streamId)),
    },
  },
};
