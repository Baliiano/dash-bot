const mongoose = require('mongoose');

// Model de produtos da loja
const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  description: {
    type: String,
    required: true,
  },
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  imageUrl: {
    type: String,
    default: null,
  },
  // Array de itens do estoque (ex: "usuario:senha")
  stock: {
    type: [String],
    default: [],
  },
  // Produto ativo ou inativo
  status: {
    type: Boolean,
    default: true,
  },
  // Total de vendas deste produto
  totalSold: {
    type: Number,
    default: 0,
  },
  // Visualizações acumuladas (para prova social)
  views: {
    type: Number,
    default: 0,
  },
  // Produtos relacionados para upsell/cross-sell no carrinho
  relatedProducts: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    default: [],
  },
  // Avaliações dos compradores
  ratings: {
    type: [{ userId: String, stars: Number, createdAt: { type: Date, default: Date.now } }],
    default: [],
  },
  // Média calculada das avaliações
  averageRating: {
    type: Number,
    default: 0,
  },
  // Total de avaliações
  totalRatings: {
    type: Number,
    default: 0,
  },
  // Cargo do Discord a ser dado ao comprador
  roleId: {
    type: String,
    default: null,
  },
  // Exibir avaliações publicamente no card do produto
  showRatings: {
    type: Boolean,
    default: false,
  },
  // Localização do card na vitrine (para atualizar estoque ao vivo)
  storeMessageId: { type: String, default: null },
  storeChannelId: { type: String, default: null },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Índice para fallback de upsell (top vendidos ativos)
productSchema.index({ status: 1, totalSold: -1 });

module.exports = mongoose.model('Product', productSchema);
