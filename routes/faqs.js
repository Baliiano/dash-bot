const express = require('express');
const router = express.Router();
const FAQ = require('../../src/models/FAQ');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const faqs = await FAQ.find({ guildId: req.user.guildId }).sort({ position: 1 }).lean();
    res.json(faqs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { question, answer } = req.body;
    if (!question || !answer) {
      return res.status(400).json({ error: 'question e answer são obrigatórios.' });
    }
    const maxPos = await FAQ.findOne({ guildId: req.user.guildId }).sort({ position: -1 }).select('position').lean();
    const faq = await FAQ.create({
      guildId: req.user.guildId,
      question: String(question).trim(),
      answer: String(answer).trim(),
      position: (maxPos?.position ?? -1) + 1,
    });
    res.status(201).json(faq);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { question, answer, active } = req.body;
    const update = {};
    if (question !== undefined) update.question = String(question).trim();
    if (answer !== undefined) update.answer = String(answer).trim();
    if (active !== undefined) update.active = active === true || active === 'true';
    const faq = await FAQ.findOneAndUpdate(
      { _id: req.params.id, guildId: req.user.guildId },
      { $set: update },
      { new: true }
    );
    if (!faq) return res.status(404).json({ error: 'FAQ não encontrada.' });
    res.json({ ok: true, faq });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reordenar FAQs: recebe [{id, position}, ...]
router.patch('/reorder', async (req, res) => {
  try {
    const { itens } = req.body;
    if (!Array.isArray(itens)) return res.status(400).json({ error: 'itens deve ser array.' });
    await Promise.all(itens.map(({ id, position }) =>
      FAQ.findOneAndUpdate(
        { _id: id, guildId: req.user.guildId },
        { $set: { position: parseInt(position) } }
      )
    ));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await FAQ.findOneAndDelete({ _id: req.params.id, guildId: req.user.guildId });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
