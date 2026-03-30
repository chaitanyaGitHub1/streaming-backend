const mongoose = require('mongoose');
const { Schema } = mongoose;

const FollowSchema = new Schema({
  follower: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  following: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

// Ensure a user can only follow another user once
FollowSchema.index({ follower: 1, following: 1 }, { unique: true });
FollowSchema.index({ following: 1 }); // get all followers of a user
FollowSchema.index({ follower: 1 });  // get all following of a user

FollowSchema.set('toJSON', { virtuals: true });
FollowSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Follow', FollowSchema);
