const express = require('express');
const router = express.Router();
const Coupon = require('../../src/models/Coupon');
const { criarCupom } = require('../../src/services/couponService');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const filtro = { $or: [{ guildId }, { guildId: null }] };
    if (req.query.active === '1') filtro.active = true;
    if (req.query.active === '0') filtro.active = false;
    const cupons = await Coupon.find(filtro).sort({ createdAt: -1 }).lean();
    res.json(cupons);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const { code, type, value, expiresAt, maxUses } = req.body;
    if (!code || !type || !value) {
      return res.status(400).json({ error: 'code, type e value são obrigatórios.' });
    }
    if (!['percent', 'fixed'].includes(type)) {
      return res.status(400).json({ error: 'type deve ser "percent" ou "fixed".' });
    }
    const cupom = await criarCupom({
      code: String(code).toUpperCase().trim(),
      type,
      value: parseFloat(value),
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      maxUses: maxUses ? parseInt(maxUses) : null,
      guildId,
    });
    res.status(201).json(cupom);
  } catch (err) {
    res.status(err.message.includes('Já existe') ? 409 : 500).json({ error: err.message });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const cupom = await Coupon.findById(req.params.id);
    if (!cupom) return res.status(404).json({ error: 'Cupom não encontrado.' });
    if (cupom.guildId && cupom.guildId !== guildId) {
      return res.status(403).json({ error: 'Este cupom pertence a outro servidor.' });
    }
    if (req.body.active !== undefined) cupom.active = req.body.active === true || req.body.active === 'true';
    if (req.body.expiresAt !== undefined) cupom.expiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : null;
    if (req.body.maxUses !== undefined) cupom.maxUses = req.body.maxUses ? parseInt(req.body.maxUses) : null;
    await cupom.save();
    res.json({ ok: true, cupom });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const cupom = await Coupon.findById(req.params.id);
    if (!cupom) return res.status(404).json({ error: 'Cupom não encontrado.' });
    if (cupom.guildId && cupom.guildId !== guildId) {
      return res.status(403).json({ error: 'Este cupom pertence a outro servidor.' });
    }
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
