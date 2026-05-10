const express = require('express');
const router = express.Router();
const Product = require('../../src/models/Product');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const includeInactive = req.query.all === '1';
    const filtro = includeInactive ? {} : { status: true };
    const produtos = await Product.find(filtro)
      .select('-stock -ratings')
      .sort({ totalSold: -1 })
      .lean();
    // Adicionar contagem de estoque
    const comEstoque = await Promise.all(produtos.map(async (p) => {
      const completo = await Product.findById(p._id).select('stock').lean();
      return { ...p, stockCount: completo?.stock?.length ?? 0 };
    }));
    res.json(comEstoque);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, description, price, imageUrl, roleId, showRatings } = req.body;
    if (!name || !description || !price) {
      return res.status(400).json({ error: 'name, description e price são obrigatórios.' });
    }
    const produto = await Product.create({
      name: String(name).trim(),
      description: String(description).trim(),
      price: parseFloat(price),
      imageUrl: imageUrl || null,
      roleId: roleId || null,
      showRatings: showRatings === 'true' || showRatings === true,
    });
    res.status(201).json(produto);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const produto = await Product.findById(req.params.id).lean();
    if (!produto) return res.status(404).json({ error: 'Produto não encontrado.' });
    // Ocultar parcialmente itens do estoque (mostra só contagem e primeiros 3 mascarados)
    const stockCount = produto.stock?.length ?? 0;
    const stockPreview = (produto.stock || []).slice(0, 3).map((s) => {
      const partes = s.split(':');
      return partes.length >= 2 ? `${partes[0]}:${'*'.repeat(partes[1].length)}` : '***';
    });
    res.json({ ...produto, stock: stockPreview, stockCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { name, description, price, imageUrl, roleId, showRatings, status } = req.body;
    const update = {};
    if (name !== undefined) update.name = String(name).trim();
    if (description !== undefined) update.description = String(description).trim();
    if (price !== undefined) update.price = parseFloat(price);
    if (imageUrl !== undefined) update.imageUrl = imageUrl || null;
    if (roleId !== undefined) update.roleId = roleId || null;
    if (showRatings !== undefined) update.showRatings = showRatings === 'true' || showRatings === true;
    if (status !== undefined) update.status = status === 'true' || status === true;

    const produto = await Product.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!produto) return res.status(404).json({ error: 'Produto não encontrado.' });
    res.json({ ok: true, produto });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Adicionar itens ao estoque (textarea com um item por linha)
router.post('/:id/stock', async (req, res) => {
  try {
    const { itens } = req.body; // string com itens separados por \n
    if (!itens) return res.status(400).json({ error: 'Nenhum item enviado.' });
    const lista = String(itens).split('\n').map((s) => s.trim()).filter(Boolean);
    if (lista.length === 0) return res.status(400).json({ error: 'Nenhum item válido.' });
    const produto = await Product.findByIdAndUpdate(
      req.params.id,
      { $push: { stock: { $each: lista } } },
      { new: true }
    );
    if (!produto) return res.status(404).json({ error: 'Produto não encontrado.' });
    res.json({ ok: true, adicionados: lista.length, total: produto.stock.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Listar itens do estoque (admin vê completo)
router.get('/:id/stock', async (req, res) => {
  try {
    const produto = await Product.findById(req.params.id).select('stock name').lean();
    if (!produto) return res.status(404).json({ error: 'Produto não encontrado.' });
    res.json({ nome: produto.name, stock: produto.stock || [], total: produto.stock?.length ?? 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Remover item específico do estoque pelo índice
router.delete('/:id/stock/:index', async (req, res) => {
  try {
    const idx = parseInt(req.params.index);
    const produto = await Product.findById(req.params.id);
    if (!produto) return res.status(404).json({ error: 'Produto não encontrado.' });
    if (idx < 0 || idx >= produto.stock.length) {
      return res.status(400).json({ error: 'Índice fora do range.' });
    }
    produto.stock.splice(idx, 1);
    await produto.save();
    res.json({ ok: true, total: produto.stock.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { force } = req.query;
    if (force === '1') {
      await Product.findByIdAndDelete(req.params.id);
    } else {
      await Product.findByIdAndUpdate(req.params.id, { status: false });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
