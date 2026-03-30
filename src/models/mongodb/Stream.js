const mongoose = require('mongoose');
const { Schema } = mongoose;

const StreamSchema = new Schema({
  host: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true, maxlength: 100 },
  description: { type: String, default: '', maxlength: 500 },
  thumbnail: { type: String, default: null }, // S3 URL
  category: {
    type: String,
    enum: ['entertainment', 'gaming', 'music', 'talk', 'dance', 'education', 'other'],
    default: 'other',
  },
  status: {
    type: String,
    enum: ['live', 'ended'],
    default: 'live',
  },
  streamKey: { type: String, required: true, unique: true }, // UUID — used by streaming SDK
  viewerCount: { type: Number, default: 0 },
  peakViewers: { type: Number, default: 0 },
  totalGiftsReceived: { type: Number, default: 0 }, // in coin value
  totalGiftCount: { type: Number, default: 0 },
  chatEnabled: { type: Boolean, default: true },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date, default: null },
}, { timestamps: true });

// Indexes
StreamSchema.index({ status: 1, viewerCount: -1 }); // trending query
StreamSchema.index({ host: 1, status: 1 });
StreamSchema.index({ startedAt: -1 });

StreamSchema.set('toJSON', { virtuals: true });
StreamSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Stream', StreamSchema);
