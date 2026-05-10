const express = require('express');
const router = express.Router();
const {
  buscarEstatisticas,
  buscarFunil,
  topClientes,
  ltvMedio,
  horaDePico,
  produtosSemSaida,
  taxaProblemaEntrega,
} = require('../../src/services/statsService');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const periodo = req.query.periodo || 'mes';

    const [stats, funil, top5, ltv, horas, semSaida, problemas] = await Promise.all([
      buscarEstatisticas(guildId, periodo),
      buscarFunil(guildId, periodo).catch(() => null),
      topClientes(guildId, 5).catch(() => []),
      ltvMedio(guildId).catch(() => ({ ltvMedio: 0, clientes: 0 })),
      horaDePico(guildId, periodo).catch(() => []),
      produtosSemSaida(guildId).catch(() => []),
      taxaProblemaEntrega(guildId, periodo).catch(() => ({ taxa: 0 })),
    ]);

    res.json({ stats, funil, top5, ltv, horas, semSaida, problemas, periodo });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Resumo rápido para o card da home
router.get('/resumo', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const Order = require('../../src/models/Order');
    const Coupon = require('../../src/models/Coupon');

    const [hoje, semana, cartAbertos, cuponsAtivos] = await Promise.all([
      buscarEstatisticas(guildId, 'hoje'),
      buscarEstatisticas(guildId, 'semana'),
      Order.countDocuments({ guildId, paymentStatus: 'pending', delivered: false }),
      Coupon.countDocuments({ $or: [{ guildId }, { guildId: null }], active: true }),
    ]);

    res.json({
      faturadoHoje: hoje.totalFaturado,
      pedidosSemana: semana.numeroPedidos,
      cartAbertos,
      cuponsAtivos,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
