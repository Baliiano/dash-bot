const mongoose = require('mongoose');

// Model de pedidos/compras
const orderSchema = new mongoose.Schema({
  // ID único do pedido (UUID)
  orderId: {
    type: String,
    required: true,
    unique: true,
  },
  userId: {
    type: String,
    required: true,
    index: true,
  },
  guildId: {
    type: String,
    required: true,
    index: true,
  },
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
  },
  productName: {
    type: String,
    required: true,
  },
  // Item específico entregue ao usuário
  itemDelivered: {
    type: String,
    default: null,
  },
  // Cupom utilizado (código)
  couponUsed: {
    type: String,
    default: null,
  },
  originalPrice: {
    type: Number,
    required: true,
  },
  finalPrice: {
    type: Number,
    required: true,
  },
  // ID do pagamento no Mercado Pago
  paymentId: {
    type: String,
    default: null,
    index: true,
  },
  // Chave copia-e-cola do PIX
  pixCopiaCola: {
    type: String,
    default: null,
  },
  // Status: pending, approved, rejected, cancelled
  paymentStatus: {
    type: String,
    default: 'pending',
  },
  // Canal do carrinho
  cartChannelId: {
    type: String,
    default: null,
  },
  // ID da mensagem do embed do carrinho — usado para refresh do timer
  cartMessageId: {
    type: String,
    default: null,
  },
  // Flag anti-duplicação: só entrega uma vez
  delivered: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  paidAt: {
    type: Date,
    default: null,
  },
  // Recuperação de carrinho abandonado
  recoveryAttempted: {
    type: Boolean,
    default: false,
  },
  recoveryChannelId: {
    type: String,
    default: null,
  },
  // Quando o canal de recuperação foi criado
  recoveryChannelCreatedAt: { type: Date, default: null },
  // DM de inatividade (24h sem interação no canal) já enviada
  recoveryInactivityDmSent: { type: Boolean, default: false },
  // Quando o cliente recusou a recuperação
  recoveryRefusedAt: {
    type: Date,
    default: null,
  },
  // Cupom enviado por DM após recusa
  dmCouponSent: { type: Boolean, default: false },
  dmCouponCode: { type: String, default: null },
  dmCouponExpiresAt: { type: Date, default: null },
  couponReminderSent: { type: Boolean, default: false }, // aviso 1h antes de expirar
  secondCouponSent: { type: Boolean, default: false },   // 2º cupom após 72h

  // Avisos de expiração do carrinho
  cartWarn20Sent: { type: Boolean, default: false },
  cartWarn28Sent: { type: Boolean, default: false },

  // Confirmação de entrega (DM 6h após entrega)
  deliveredAt: { type: Date, default: null },
  deliveryConfirmSent: { type: Boolean, default: false },
  deliveryConfirmed: { type: Boolean, default: false },

  // Origem da venda — para A/B testar features de aquisição
  acquisitionFlow: {
    type: String,
    enum: ['store_card', 'comprar_agora', 'upsell', 'recovery', 'referral', 'other'],
    default: 'store_card',
  },

  // Pedido de avaliação 3d após entrega (Fase 2)
  ratingRequestSent: { type: Boolean, default: false },
  // Código de indicação usado nesta compra (creditado ao referrer na entrega)
  referralCode: { type: String, default: null },
});

// Índices compostos para queries frequentes (cron de polling, históricos, anti-recompra)
orderSchema.index({ paymentStatus: 1, delivered: 1, paymentId: 1 });
orderSchema.index({ userId: 1, productId: 1, paymentStatus: 1, delivered: 1 });
orderSchema.index({ guildId: 1, paymentStatus: 1, delivered: 1, createdAt: 1 });

module.exports = mongoose.model('Order', orderSchema);
