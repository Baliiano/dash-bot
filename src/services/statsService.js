const Order = require('../models/Order');
const User = require('../models/User');
const Product = require('../models/Product');
const logger = require('./logService');

/**
 * Retorna as datas de início e fim para um período
 */
function getPeriodo(tipo) {
  const agora = new Date();
  let inicio;

  switch (tipo) {
    case 'hoje':
      inicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
      break;
    case 'semana':
      inicio = new Date(agora);
      inicio.setDate(agora.getDate() - 7);
      break;
    case 'mes':
      inicio = new Date(agora.getFullYear(), agora.getMonth(), 1);
      break;
    case 'ano':
      inicio = new Date(agora.getFullYear(), 0, 1);
      break;
    case 'total':
    default:
      inicio = new Date(0);
      break;
  }

  return { inicio, fim: agora };
}

/**
 * Busca as estatísticas de vendas para um período e servidor
 */
async function buscarEstatisticas(guildId, periodo) {
  try {
    const { inicio, fim } = getPeriodo(periodo);

    // Pedidos aprovados no período atual
    const pedidos = await Order.find({
      guildId,
      paymentStatus: 'approved',
      delivered: true,
      paidAt: { $gte: inicio, $lte: fim },
    });

    // Calcular período anterior para comparação
    const duracao = fim - inicio;
    const inicioPeriodoAnterior = new Date(inicio.getTime() - duracao);
    const fimPeriodoAnterior = new Date(inicio.getTime() - 1);

    const pedidosAnteriores = await Order.find({
      guildId,
      paymentStatus: 'approved',
      delivered: true,
      paidAt: { $gte: inicioPeriodoAnterior, $lte: fimPeriodoAnterior },
    });

    // Total faturado
    const totalFaturado = pedidos.reduce((acc, p) => acc + p.finalPrice, 0);
    const totalFaturadoAnterior = pedidosAnteriores.reduce((acc, p) => acc + p.finalPrice, 0);

    // Variação percentual
    let variacao = null;
    if (totalFaturadoAnterior > 0) {
      variacao = ((totalFaturado - totalFaturadoAnterior) / totalFaturadoAnterior) * 100;
    }

    // Produto mais vendido
    const produtoContagem = {};
    for (const p of pedidos) {
      produtoContagem[p.productName] = (produtoContagem[p.productName] || 0) + 1;
    }
    const maisVendido = Object.entries(produtoContagem).sort((a, b) => b[1] - a[1])[0];

    // Gráfico textual dos últimos 7 dias
    const grafico = await gerarGrafico7Dias(guildId);

    return {
      totalFaturado,
      numeroPedidos: pedidos.length,
      maisVendido: maisVendido ? { nome: maisVendido[0], quantidade: maisVendido[1] } : null,
      variacao,
      grafico,
      periodo,
    };
  } catch (err) {
    logger.error(`Erro ao buscar estatísticas: ${err.message}`);
    throw err;
  }
}

/**
 * Gera gráfico textual de vendas dos últimos 7 dias
 */
async function gerarGrafico7Dias(guildId) {
  const dias = [];
  const agora = new Date();

  for (let i = 6; i >= 0; i--) {
    const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - i);
    const diaFim = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1);

    const count = await Order.countDocuments({
      guildId,
      paymentStatus: 'approved',
      paidAt: { $gte: dia, $lt: diaFim },
    });

    dias.push({
      label: dia.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
      count,
    });
  }

  // Máximo para normalizar a barra
  const maxCount = Math.max(...dias.map((d) => d.count), 1);

  const linhas = dias.map((d) => {
    const barras = Math.round((d.count / maxCount) * 10);
    const barra = '█'.repeat(barras) + '░'.repeat(10 - barras);
    return `\`${d.label}\` ${barra} **${d.count}**`;
  });

  return linhas.join('\n');
}

/**
 * Funil de conversão e abandono no período
 */
async function buscarFunil(guildId, periodo) {
  const { inicio, fim } = getPeriodo(periodo);
  const filtro = { guildId, createdAt: { $gte: inicio, $lte: fim } };

  const [criados, aprovados, cancelados, comPix] = await Promise.all([
    Order.countDocuments(filtro),
    Order.countDocuments({ ...filtro, paymentStatus: 'approved', delivered: true }),
    Order.countDocuments({ ...filtro, paymentStatus: 'cancelled' }),
    Order.countDocuments({ ...filtro, paymentId: { $ne: null } }),
  ]);

  const conversao = criados > 0 ? (aprovados / criados) * 100 : 0;
  const abandono = criados > 0 ? (cancelados / criados) * 100 : 0;
  const taxaPix = criados > 0 ? (comPix / criados) * 100 : 0;

  // Aquisição: distribuição por acquisitionFlow
  const aquisicao = await Order.aggregate([
    { $match: { ...filtro, paymentStatus: 'approved', delivered: true } },
    { $group: { _id: '$acquisitionFlow', count: { $sum: 1 } } },
  ]);

  return { criados, aprovados, cancelados, comPix, conversao, abandono, taxaPix, aquisicao };
}

/**
 * Top 5 clientes por LTV (totalSpent), com fallback de contagem de purchases.
 */
async function topClientes(guildId, limite = 5) {
  // User é global; aproximamos LTV por todas compras do user neste guild
  const orders = await Order.aggregate([
    { $match: { guildId, paymentStatus: 'approved', delivered: true } },
    { $group: { _id: '$userId', totalSpent: { $sum: '$finalPrice' }, compras: { $sum: 1 } } },
    { $sort: { totalSpent: -1 } },
    { $limit: limite },
  ]);
  return orders;
}

/**
 * LTV médio do guild (por usuário com pelo menos 1 compra aprovada).
 */
async function ltvMedio(guildId) {
  const grupo = await Order.aggregate([
    { $match: { guildId, paymentStatus: 'approved', delivered: true } },
    { $group: { _id: '$userId', totalSpent: { $sum: '$finalPrice' } } },
    { $group: { _id: null, ltvMedio: { $avg: '$totalSpent' }, clientes: { $sum: 1 } } },
  ]);
  return grupo[0] || { ltvMedio: 0, clientes: 0 };
}

/**
 * Hora de pico no período — distribuição de paidAt por hora (0-23).
 */
async function horaDePico(guildId, periodo) {
  const { inicio, fim } = getPeriodo(periodo);
  const dist = await Order.aggregate([
    {
      $match: {
        guildId,
        paymentStatus: 'approved',
        delivered: true,
        paidAt: { $gte: inicio, $lte: fim, $ne: null },
      },
    },
    { $group: { _id: { $hour: '$paidAt' }, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  return dist;
}

/**
 * Produtos sem saída — ativos com totalSold=0 há mais de 30 dias.
 */
async function produtosSemSaida(guildId) {
  const limite30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  return Product.find({
    status: true,
    totalSold: 0,
    createdAt: { $lt: limite30d },
  }).select('name price createdAt views').limit(20);
}

/**
 * Taxa de problema na entrega (deliveryConfirmed=false / delivered=true) na janela.
 */
async function taxaProblemaEntrega(guildId, periodo) {
  const { inicio, fim } = getPeriodo(periodo);
  const [entregues, comProblema] = await Promise.all([
    Order.countDocuments({
      guildId,
      delivered: true,
      deliveredAt: { $gte: inicio, $lte: fim },
    }),
    Order.countDocuments({
      guildId,
      delivered: true,
      deliveryConfirmed: false,
      deliveredAt: { $gte: inicio, $lte: fim },
    }),
  ]);
  const taxa = entregues > 0 ? (comProblema / entregues) * 100 : 0;
  return { entregues, comProblema, taxa };
}

module.exports = {
  buscarEstatisticas,
  buscarFunil,
  topClientes,
  ltvMedio,
  horaDePico,
  produtosSemSaida,
  taxaProblemaEntrega,
};
