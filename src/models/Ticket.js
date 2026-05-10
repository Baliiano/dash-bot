const mongoose = require('mongoose');

// Model de tickets de suporte
const ticketSchema = new mongoose.Schema({
  ticketId: {
    type: String,
    required: true,
    unique: true,
  },
  userId: {
    type: String,
    required: true,
  },
  channelId: {
    type: String,
    required: true,
  },
  // suporte, compra, parceria
  category: {
    type: String,
    required: true,
  },
  // open, closed
  status: {
    type: String,
    default: 'open',
  },
  // Caminho do arquivo HTML gerado
  transcriptPath: {
    type: String,
    default: null,
  },
  // Histórico de mensagens coletadas ao fechar
  messages: [
    {
      authorId: String,
      authorTag: String,
      authorAvatar: String,
      content: String,
      timestamp: Date,
    },
  ],
  guildId: {
    type: String,
    default: null,
  },
  // Última vez que staff/admin respondeu no ticket
  staffLastReplyAt: {
    type: Date,
    default: null,
  },
  // Última vez que o cliente escreveu no ticket
  lastClientMessageAt: {
    type: Date,
    default: null,
  },
  // Última vez que o cliente respondeu após a staff
  clientRepliedAfterStaff: {
    type: Boolean,
    default: true, // começa true para não fechar tickets sem resposta da staff
  },
  // Se o aviso de "será fechado em breve" já foi enviado
  autoCloseWarned: {
    type: Boolean,
    default: false,
  },
  // FAQ selecionada pelo cliente
  faqSelectedAt: { type: Date, default: null },
  resolvedCheckSent: { type: Boolean, default: false },

  // Pós-fechamento
  closedReason: { type: String, default: null },
  // valores: 'manual' | 'auto-inatividade' | 'auto-faq' | 'auto-sem-atividade'
  closedAtTimestamp: { type: Date, default: null },
  postCloseFollowupSent: { type: Boolean, default: false },
  postCloseFollowupAnswer: { type: String, default: null },
  // valores: 'sim' | 'nao'

  createdAt: {
    type: Date,
    default: Date.now,
  },
  closedAt: {
    type: Date,
    default: null,
  },
  // ID de quem fechou o ticket
  closedBy: {
    type: String,
    default: null,
  },
});

module.exports = mongoose.model('Ticket', ticketSchema);
