const { PubSub } = require('graphql-subscriptions');

// Single shared PubSub instance for the whole server
const pubsub = new PubSub();

// Subscription event name helpers
const EVENTS = {
  // newMessage(streamId)
  NEW_MESSAGE: (streamId) => `NEW_MESSAGE_${streamId}`,
  // giftReceived(streamId)
  GIFT_RECEIVED: (streamId) => `GIFT_RECEIVED_${streamId}`,
  // viewerCount(streamId)
  VIEWER_COUNT_UPDATED: (streamId) => `VIEWER_COUNT_UPDATED_${streamId}`,
  // stream went live (followerId feed)
  STREAM_STARTED: 'STREAM_STARTED',
};

module.exports = { pubsub, EVENTS };
