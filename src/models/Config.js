const mongoose = require('mongoose');

// Model de configurações do servidor
const configSchema = new mongoose.Schema({
  guildId: {
    type: String,
    required: true,
    unique: true,
  },
  adminRoleId: { type: String, default: null },
  staffRoleId: { type: String, default: null },
  clientRoleId: { type: String, default: null },
  ticketCategoryId: { type: String, default: null }, // legado — use ticketCategoryIds
  ticketCategoryIds: { type: [String], default: [] }, // até 3 categorias em ordem de prioridade
  cartCategoryId: { type: String, default: null },
  logChannelId: { type: String, default: null },     // legado
  logTicketChannelId: { type: String, default: null }, // logs de tickets
  logCartChannelId: { type: String, default: null },   // logs de compras/carrinho
  mercadoPagoToken: { type: String, default: null },
  storeIconUrl: { type: String, default: null },
  recoveryCategoryId: { type: String, default: null },   // categoria para canais de recuperação de carrinho
  doubtsCategoryId:   { type: String, default: null },   // categoria para canais de dúvidas de compra
  ticketAutoCloseHours: { type: Number, default: 24 },   // horas de inatividade para auto-fechar ticket
  postTicketLogChannelId: { type: String, default: null }, // canal admin pós-fechamento de ticket
  // Feed público de vendas (prova social)
  salesFeedChannelId: { type: String, default: null },
  // Boas-vindas / onboarding
  welcomeChannelId: { type: String, default: null },
  storeChannelId: { type: String, default: null },
  updatedAt: { type: Date, default: Date.now },
});

// Atualizar data ao salvar
configSchema.pre('save', function (next) {
  this.updatedAt = new Date();
  next();
});

module.exports = mongoose.model('Config', configSchema);
