const express = require('express');
const router = express.Router();
const Ticket = require('../../src/models/Ticket');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const filtro = { guildId };
    if (req.query.status) filtro.status = req.query.status;
    if (req.query.category) filtro.category = req.query.category;

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;

    const [tickets, total] = await Promise.all([
      Ticket.find(filtro)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-messages')
        .lean(),
      Ticket.countDocuments(filtro),
    ]);

    res.json({ tickets, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findOne({ ticketId: req.params.id, guildId: req.user.guildId }).lean();
    if (!ticket) return res.status(404).json({ error: 'Ticket não encontrado.' });
    res.json(ticket);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Fechar ticket via dashboard (sem client Discord — só atualiza no DB e gera transcript se disponível)
router.post('/:id/close', async (req, res) => {
  try {
    const ticket = await Ticket.findOne({ ticketId: req.params.id, guildId: req.user.guildId });
    if (!ticket) return res.status(404).json({ error: 'Ticket não encontrado.' });
    if (ticket.status === 'closed') return res.json({ ok: true, message: 'Ticket já fechado.' });

    ticket.status = 'closed';
    ticket.closedAt = new Date();
    ticket.closedAtTimestamp = new Date();
    ticket.closedBy = `dashboard:${req.user.id}`;
    ticket.closedReason = req.body.motivo || 'fechado-via-dashboard';
    await ticket.save();

    res.json({ ok: true, ticketId: ticket.ticketId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
