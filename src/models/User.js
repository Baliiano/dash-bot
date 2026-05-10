const mongoose = require('mongoose');

// Model de dados do usuário
const userSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    unique: true,
  },
  // Referências para os pedidos do usuário
  purchases: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
    },
  ],
  // [LEGADO] Mantidos para retrocompat — preferir `openCarts` (por guild)
  openCartChannelId: {
    type: String,
    default: null,
  },
  hasOpenCart: {
    type: Boolean,
    default: false,
  },
  // Carrinhos abertos por guild — chave: guildId, valor: channelId
  openCarts: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  lastPurchaseAt: { type: Date, default: null },
  lastReengagementSentAt: { type: Date, default: null },
  // Cupom de boas-vindas/1ª compra já enviado neste guild
  firstPurchaseCouponSent: { type: Boolean, default: false },
  // Programa de indicação
  referralCode: { type: String, default: null, index: true, sparse: true },
  referredBy: { type: String, default: null }, // userId de quem indicou
  referralCount: { type: Number, default: 0 },
  referralRewardsEarned: { type: Number, default: 0 },
  // LTV cacheado — somatório das compras aprovadas+entregues
  totalSpent: { type: Number, default: 0 },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('User', userSchema);
