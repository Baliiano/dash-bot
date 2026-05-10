const mongoose = require('mongoose');

// Model de cupons de desconto
const couponSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    uppercase: true,
    trim: true,
  },
  // guildId define o escopo do cupom; null = cupom global/legacy
  guildId: {
    type: String,
    default: null,
    index: true,
  },
  // percent = porcentagem, fixed = valor fixo
  type: {
    type: String,
    enum: ['percent', 'fixed'],
    required: true,
  },
  // Valor do desconto (ex: 10 = 10% ou R$10,00)
  value: {
    type: Number,
    required: true,
    min: 0,
  },
  expiresAt: {
    type: Date,
    default: null,
  },
  maxUses: {
    type: Number,
    default: null, // null = ilimitado
  },
  usedCount: {
    type: Number,
    default: 0,
  },
  // IDs dos usuários que usaram
  usedBy: {
    type: [String],
    default: [],
  },
  active: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Código é único dentro de um guild (e único entre os globais quando guildId=null)
couponSchema.index({ code: 1, guildId: 1 }, { unique: true });

module.exports = mongoose.model('Coupon', couponSchema);
