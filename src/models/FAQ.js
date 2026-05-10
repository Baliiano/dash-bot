const mongoose = require('mongoose');

const faqSchema = new mongoose.Schema({
  guildId:    { type: String, required: true },
  question:   { type: String, required: true }, // Label curto para o dropdown
  answer:     { type: String, required: true }, // Resposta completa do bot
  position:   { type: Number, default: 0 },     // Ordem no dropdown
  usageCount: { type: Number, default: 0 },
  active:     { type: Boolean, default: true },
  createdAt:  { type: Date, default: Date.now },
});

module.exports = mongoose.model('FAQ', faqSchema);
