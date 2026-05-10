const express = require('express');
const router = express.Router();
const Config = require('../../src/models/Config');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const config = await Config.findOne({ guildId }).lean();
    res.json(config || {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/', async (req, res) => {
  try {
    const guildId = req.user.guildId;
    const campos = [
      'adminRoleId', 'staffRoleId', 'clientRoleId',
      'ticketCategoryIds', 'cartCategoryId',
      'logCartChannelId', 'logTicketChannelId',
      'mercadoPagoToken', 'storeIconUrl',
      'recoveryCategoryId', 'doubtsCategoryId',
      'ticketAutoCloseHours', 'postTicketLogChannelId',
      'salesFeedChannelId', 'welcomeChannelId', 'storeChannelId',
    ];
    const update = {};
    for (const campo of campos) {
      if (req.body[campo] !== undefined) {
        update[campo] = req.body[campo] === '' ? null : req.body[campo];
      }
    }
    const config = await Config.findOneAndUpdate(
      { guildId },
      { $set: update },
      { new: true, upsert: true }
    );
    res.json({ ok: true, config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
