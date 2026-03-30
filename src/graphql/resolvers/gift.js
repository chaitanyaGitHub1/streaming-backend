const Gift = require('../../models/mongodb/Gift');
const Stream = require('../../models/mongodb/Stream');
const User = require('../../models/mongodb/User');
const ChatMessage = require('../../models/mongodb/ChatMessage');
const { deductCoins, addCoins } = require('../../services/coinService');
const { pubsub, EVENTS } = require('../../utils/pubsub');

function requireAuth(context) {
  if (!context.user) throw new Error('Authentication required');
}

module.exports = {
  Query: {
    async getGiftCatalog() {
      const gifts = await Gift.find({ isActive: true }).sort({ displayOrder: 1 });
      return gifts.map((g) => ({
        id: g._id.toString(),
        name: g.name,
        emoji: g.emoji,
        coinCost: g.coinCost,
        animationType: g.animationType,
      }));
    },
  },

  Mutation: {
    async sendGift(_, { streamId, giftId }, context) {
      requireAuth(context);

      const [stream, gift, sender] = await Promise.all([
        Stream.findById(streamId).populate('host'),
        Gift.findById(giftId),
        User.findById(context.user.userId),
      ]);

      if (!stream || stream.status !== 'live') throw new Error('Stream is not live');
      if (!gift) throw new Error('Gift not found');
      if (!sender) throw new Error('Sender not found');
      if (sender.coins.balance < gift.coinCost) {
        throw new Error(`Insufficient coins. Need ${gift.coinCost}, have ${sender.coins.balance}`);
      }

      // Deduct coins from sender
      await deductCoins(context.user.userId, gift.coinCost, 'gift_sent', {
        streamId: stream._id,
        giftId: gift._id,
        giftName: gift.name,
        toUserId: stream.host._id,
      });

      // Credit coins to streamer
      await addCoins(stream.host._id.toString(), gift.coinCost, 'gift_received', {
        streamId: stream._id,
        giftId: gift._id,
        giftName: gift.name,
        fromUserId: context.user.userId,
      });

      // Update stream gift stats
      await Stream.findByIdAndUpdate(streamId, {
        $inc: {
          totalGiftsReceived: gift.coinCost,
          totalGiftCount: 1,
        },
      });

      // Update host gift stats
      await User.findByIdAndUpdate(stream.host._id, {
        $inc: { 'stats.totalGiftsReceived': gift.coinCost },
      });

      // Save a gift chat message
      await ChatMessage.create({
        stream: streamId,
        sender: context.user.userId,
        type: 'gift',
        giftRef: gift._id,
        giftName: gift.name,
        giftEmoji: gift.emoji,
        coinCost: gift.coinCost,
      });

      const giftEvent = {
        id: `${context.user.userId}-${giftId}-${Date.now()}`,
        sender: {
          id: sender._id.toString(),
          name: sender.profile.name,
          username: sender.profile.username || null,
          avatar: sender.profile.avatar || null,
          role: sender.role,
          level: sender.profile.level,
          isLive: sender.isLive,
          coins: sender.coins,
          stats: sender.stats,
          createdAt: sender.createdAt.toISOString(),
        },
        giftName: gift.name,
        giftEmoji: gift.emoji,
        coinCost: gift.coinCost,
        streamId,
        sentAt: new Date().toISOString(),
      };

      // Publish to both gift and chat subscription channels
      pubsub.publish(EVENTS.GIFT_RECEIVED(streamId), { onGiftReceived: giftEvent });
      pubsub.publish(EVENTS.NEW_MESSAGE(streamId), {
        onMessage: {
          id: `gift-${Date.now()}`,
          sender: giftEvent.sender,
          streamId,
          message: `sent a ${gift.emoji} ${gift.name}!`,
          type: 'gift',
          giftName: gift.name,
          giftEmoji: gift.emoji,
          coinCost: gift.coinCost,
          createdAt: new Date().toISOString(),
        },
      });

      return giftEvent;
    },
  },

  Subscription: {
    onGiftReceived: {
      subscribe: (_, { streamId }) => pubsub.asyncIterator(EVENTS.GIFT_RECEIVED(streamId)),
    },
  },
};
