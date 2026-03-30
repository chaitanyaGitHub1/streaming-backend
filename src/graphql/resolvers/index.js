const authResolvers = require('./auth');
const userResolvers = require('./user');
const streamResolvers = require('./stream');
const giftResolvers = require('./gift');
const chatResolvers = require('./chat');
const followResolvers = require('./follow');
const feedResolvers = require('./feed');

const resolvers = {
  Query: {
    _empty: () => '',
    ...userResolvers.Query,
    ...streamResolvers.Query,
    ...giftResolvers.Query,
    ...chatResolvers.Query,
    ...followResolvers.Query,
    ...feedResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...userResolvers.Mutation,
    ...streamResolvers.Mutation,
    ...giftResolvers.Mutation,
    ...chatResolvers.Mutation,
    ...followResolvers.Mutation,
  },
  Subscription: {
    ...streamResolvers.Subscription,
    ...giftResolvers.Subscription,
    ...chatResolvers.Subscription,
  },
};

module.exports = resolvers;
