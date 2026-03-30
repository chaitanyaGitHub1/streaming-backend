const mongoose = require('mongoose');
const { Schema } = mongoose;

// The gift catalog — items users can send during a live stream
const GiftSchema = new Schema({
  name: { type: String, required: true },
  emoji: { type: String, required: true },   // displayed in chat / animation
  coinCost: { type: Number, required: true }, // how many coins it costs to send
  animationType: {
    type: String,
    enum: ['simple', 'sparkle', 'explosion', 'fullscreen'],
    default: 'simple',
  },
  isActive: { type: Boolean, default: true },
  displayOrder: { type: Number, default: 0 }, // sort order in gift tray
}, { timestamps: true });

GiftSchema.set('toJSON', { virtuals: true });
GiftSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Gift', GiftSchema);
