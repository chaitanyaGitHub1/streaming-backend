const User = require('../models/mongodb/User');
const { admin, firebaseInitialized } = require('../utils/firebase');

/**
 * Send a push notification to all followers when a streamer goes live.
 */
async function sendGoLiveNotification(streamerId, streamTitle) {
  if (!firebaseInitialized) return;

  try {
    const followers = await User.find({
      _id: {
        $in: await require('../models/mongodb/Follow')
          .find({ following: streamerId })
          .distinct('follower'),
      },
      fcmTokens: { $exists: true, $not: { $size: 0 } },
    }).select('fcmTokens');

    const tokens = followers.flatMap((u) => u.fcmTokens);
    if (tokens.length === 0) return;

    await admin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: '🔴 Live Now!',
        body: streamTitle,
      },
      data: {
        type: 'STREAMER_LIVE',
        streamerId,
      },
      android: { priority: 'high' },
      apns: { payload: { aps: { contentAvailable: true } } },
    });

    console.log(`[NOTIF] Go-live notification sent to ${tokens.length} devices`);
  } catch (err) {
    console.warn('[NOTIF] Go-live notification failed:', err.message);
  }
}

/**
 * Notify a user that someone followed them.
 */
async function sendFollowNotification(targetUserId, followerUserId) {
  if (!firebaseInitialized) return;

  try {
    const [target, follower] = await Promise.all([
      User.findById(targetUserId).select('fcmTokens'),
      User.findById(followerUserId).select('profile'),
    ]);

    if (!target?.fcmTokens?.length) return;

    await admin.messaging().sendEachForMulticast({
      tokens: target.fcmTokens,
      notification: {
        title: 'New Follower! 🎉',
        body: `${follower?.profile?.name || 'Someone'} started following you`,
      },
      data: {
        type: 'NEW_FOLLOWER',
        followerId: followerUserId,
      },
    });
  } catch (err) {
    console.warn('[NOTIF] Follow notification failed:', err.message);
  }
}

module.exports = { sendGoLiveNotification, sendFollowNotification };
