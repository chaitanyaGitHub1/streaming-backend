const ChatMessage = require('../../models/mongodb/ChatMessage');
const Stream = require('../../models/mongodb/Stream');
const User = require('../../models/mongodb/User');
const { pubsub, EVENTS } = require('../../utils/pubsub');

function requireAuth(context) {
  if (!context.user) throw new Error('Authentication required');
}

async function formatMessage(msg) {
  if (!msg.populated('sender')) {
    await msg.populate('sender');
  }
  const sender = msg.sender;
  return {
    id: msg._id.toString(),
    sender: sender
      ? {
          id: sender._id.toString(),
          name: sender.profile?.name,
          username: sender.profile?.username || null,
          avatar: sender.profile?.avatar || null,
          role: sender.role,
          level: sender.profile?.level || 1,
          isLive: sender.isLive,
          coins: sender.coins || { balance: 0, totalEarned: 0, totalSpent: 0 },
          stats: sender.stats || { followerCount: 0, followingCount: 0, totalStreams: 0, totalGiftsReceived: 0 },
          createdAt: sender.createdAt?.toISOString() || new Date().toISOString(),
        }
      : null,
    streamId: msg.stream.toString(),
    message: msg.message || null,
    type: msg.type,
    giftName: msg.giftName || null,
    giftEmoji: msg.giftEmoji || null,
    coinCost: msg.coinCost || null,
    createdAt: msg.createdAt.toISOString(),
  };
}

module.exports = {
  Query: {
    async getChatHistory(_, { streamId, limit = 50 }) {
      const messages = await ChatMessage.find({ stream: streamId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate('sender');
      return Promise.all(messages.reverse().map(formatMessage));
    },
  },

  Mutation: {
    async sendMessage(_, { streamId, message }, context) {
      requireAuth(context);

      const stream = await Stream.findById(streamId);
      if (!stream || stream.status !== 'live') throw new Error('Stream is not live');
      if (!stream.chatEnabled) throw new Error('Chat is disabled for this stream');

      const msg = await ChatMessage.create({
        stream: streamId,
        sender: context.user.userId,
        message: message.substring(0, 300), // enforce max length
        type: 'text',
      });
      await msg.populate('sender');

      const formatted = await formatMessage(msg);

      pubsub.publish(EVENTS.NEW_MESSAGE(streamId), { onMessage: formatted });

      return formatted;
    },
  },

  Subscription: {
    onMessage: {
      subscribe: (_, { streamId }) => pubsub.asyncIterator(EVENTS.NEW_MESSAGE(streamId)),
    },
  },
};
