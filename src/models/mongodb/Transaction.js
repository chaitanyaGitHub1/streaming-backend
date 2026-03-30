const mongoose = require('mongoose');
const { Schema } = mongoose;

const TransactionSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: {
    type: String,
    enum: ['coin_purchase', 'gift_sent', 'gift_received', 'withdrawal', 'bonus'],
    required: true,
  },
  amount: { type: Number, required: true },    // positive = credit, negative = debit
  balanceAfter: { type: Number, required: true }, // snapshot of balance after transaction
  meta: {
    streamId: { type: Schema.Types.ObjectId, ref: 'Stream', default: null },
    giftId: { type: Schema.Types.ObjectId, ref: 'Gift', default: null },
    giftName: { type: String, default: null },
    toUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // gift recipient
    fromUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // gift sender
    description: { type: String, default: '' },
  },
}, { timestamps: true });

TransactionSchema.index({ user: 1, createdAt: -1 });
TransactionSchema.index({ type: 1 });

TransactionSchema.set('toJSON', { virtuals: true });
TransactionSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Transaction', TransactionSchema);
