// Constantes globais do bot Baliz Store

module.exports = {
  // Nome do bot
  BOT_NAME: 'Baliz Store',

  // Tempo máximo de espera por pagamento (em minutos)
  PAYMENT_EXPIRY_MINUTES: 30,

  // Prefixo dos canais
  CART_CHANNEL_PREFIX: '🛒',
  TICKET_CHANNEL_PREFIX: '🎫',

  // Categorias de tickets
  TICKET_CATEGORIES: {
    SUPORTE: 'suporte',
    COMPRA: 'compra',
    PARCERIA: 'parceria',
  },

  // Status de pagamento
  PAYMENT_STATUS: {
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    CANCELLED: 'cancelled',
  },

  // Status de ticket
  TICKET_STATUS: {
    OPEN: 'open',
    CLOSED: 'closed',
  },

  // Tipos de desconto de cupom
  COUPON_TYPE: {
    PERCENT: 'percent',
    FIXED: 'fixed',
  },

  // Pasta de transcrições
  TRANSCRIPTS_DIR: './transcripts',
};
