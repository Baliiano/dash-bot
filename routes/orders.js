const express = require('express');
const router = express.Router();
const Order = require('../../src/models/Order');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;

    const filtro = { guildId };
    if (req.query.status) filtro.paymentStatus = req.query.status;
    if (req.query.delivered) filtro.delivered = req.query.delivered === '1';
    if (req.query.from) filtro.createdAt = { $gte: new Date(req.query.from) };
    if (req.query.to) {
      filtro.createdAt = { ...(filtro.createdAt || {}), $lte: new Date(req.query.to) };
    }

    const [orders, total] = await Promise.all([
      Order.find(filtro)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-pixCopiaCola -itemDelivered')
        .lean(),
      Order.countDocuments(filtro),
    ]);

    res.json({ orders, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
