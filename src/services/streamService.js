const { AccessToken, RoomServiceClient } = require('livekit-server-sdk');

const LIVEKIT_URL = process.env.LIVEKIT_URL || '';
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || '';
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET || '';

// Token TTLs
const PUBLISHER_TTL = 60 * 60 * 6;  // 6 hours — for the streamer
const VIEWER_TTL    = 60 * 60 * 4;  // 4 hours — for a viewer

/**
 * Check whether LiveKit credentials are configured.
 */
function isLiveKitConfigured() {
  return !!(LIVEKIT_URL && LIVEKIT_API_KEY && LIVEKIT_API_SECRET);
}

function getRoomServiceUrl() {
  if (!LIVEKIT_URL) return LIVEKIT_URL;
  if (LIVEKIT_URL.startsWith('wss://')) return LIVEKIT_URL.replace('wss://', 'https://');
  if (LIVEKIT_URL.startsWith('ws://')) return LIVEKIT_URL.replace('ws://', 'http://');
  return LIVEKIT_URL;
}

/**
 * Generate a LiveKit JWT for the HOST (publisher).
 * The token allows the streamer to publish video/audio into the room.
 *
 * @param {string} userId    - Mongo User _id (used as participant identity)
 * @param {string} streamKey - UUID that maps to the LiveKit room name
 * @returns {string}  JWT token string
 */
async function generateStreamToken(userId, streamKey) {
  if (!isLiveKitConfigured()) {
    console.warn('[LiveKit] Credentials not set — returning dev stub token');
    return `DevToken_publisher_${userId}_${streamKey}`;
  }

  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: userId,
    ttl: PUBLISHER_TTL,
  });

  at.addGrant({
    roomJoin: true,
    room: streamKey,
    canPublish: true,       // streamer can publish camera/mic
    canSubscribe: true,     // streamer can see other participants
    canPublishData: true,   // can send data messages
  });

  const token = await at.toJwt();
  console.log(`[LiveKit] Publisher token generated for user ${userId}, room ${streamKey}`);
  return token;
}

/**
 * Generate a LiveKit JWT for a VIEWER (subscriber only).
 * The token allows a viewer to receive the stream but NOT publish.
 *
 * @param {string} userId    - Mongo User _id (used as participant identity)
 * @param {string} streamKey - UUID that maps to the LiveKit room name
 * @returns {string}  JWT token string
 */
async function generateViewerToken(userId, streamKey) {
  if (!isLiveKitConfigured()) {
    console.warn('[LiveKit] Credentials not set — returning dev stub token');
    return `DevToken_viewer_${userId}_${streamKey}`;
  }

  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: userId,
    ttl: VIEWER_TTL,
  });

  at.addGrant({
    roomJoin: true,
    room: streamKey,
    canPublish: false,      // viewers cannot publish
    canSubscribe: true,     // viewers receive the stream
    canPublishData: false,
  });

  const token = await at.toJwt();
  console.log(`[LiveKit] Viewer token generated for user ${userId}, room ${streamKey}`);
  return token;
}

/**
 * Delete the LiveKit room when a stream ends.
 * This disconnects all participants immediately.
 *
 * @param {string} streamKey - room name (UUID)
 */
async function deleteRoom(streamKey) {
  if (!isLiveKitConfigured()) {
    console.warn('[LiveKit] Credentials not set — skipping room deletion');
    return;
  }

  try {
    const svc = new RoomServiceClient(getRoomServiceUrl(), LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
    await svc.deleteRoom(streamKey);
    console.log(`[LiveKit] Room deleted: ${streamKey}`);
  } catch (err) {
    // Room may already be gone — not a fatal error
    console.warn(`[LiveKit] Could not delete room ${streamKey}:`, err.message);
  }
}

/**
 * Get current participant count in a LiveKit room.
 * Used to sync viewerCount if needed.
 *
 * @param {string} streamKey
 * @returns {number} participant count
 */
async function getRoomParticipantCount(streamKey) {
  if (!isLiveKitConfigured()) return 0;

  try {
    const svc = new RoomServiceClient(getRoomServiceUrl(), LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
    const participants = await svc.listParticipants(streamKey);
    return participants.length;
  } catch {
    return 0;
  }
}

module.exports = {
  generateStreamToken,
  generateViewerToken,
  deleteRoom,
  getRoomParticipantCount,
  isLiveKitConfigured,
  LIVEKIT_URL,
};
