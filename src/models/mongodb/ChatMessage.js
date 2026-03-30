const mongoose = require('mongoose');
const { Schema } = mongoose;

const ChatMessageSchema = new Schema({
  stream: { type: Schema.Types.ObjectId, ref: 'Stream', required: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, maxlength: 300 },
  type: {
    type: String,
    enum: ['text', 'gift', 'system', 'join', 'leave'],
    default: 'text',
  },
  // For gift messages
  giftRef: { type: Schema.Types.ObjectId, ref: 'Gift', default: null },
  giftName: { type: String, default: null },
  giftEmoji: { type: String, default: null },
  coinCost: { type: Number, default: null },
}, { timestamps: true });

ChatMessageSchema.index({ stream: 1, createdAt: -1 });

ChatMessageSchema.set('toJSON', { virtuals: true });
ChatMessageSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('ChatMessage', ChatMessageSchema);
