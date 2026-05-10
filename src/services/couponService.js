const Coupon = require('../models/Coupon');
const logger = require('./logService');

// Filtro de escopo: cupom do guild atual OU cupom global (guildId=null/legacy).
function escopoGuild(guildId) {
  return { $or: [{ guildId: guildId || null }, { guildId: null }] };
}

/**
 * Valida um cupom para um usuário e produto
 * Retorna { valido, desconto, mensagem }
 */
async function validarCupom(codigo, userId, precoOriginal, guildId) {
  try {
    const cupom = await Coupon.findOne({
      code: codigo.toUpperCase(),
      active: true,
      ...escopoGuild(guildId),
    });

    if (!cupom) {
      return { valido: false, desconto: 0, mensagem: 'Cupom não encontrado ou inativo.' };
    }

    if (cupom.expiresAt && new Date() > cupom.expiresAt) {
      return { valido: false, desconto: 0, mensagem: 'Este cupom já expirou.' };
    }

    if (cupom.maxUses !== null && cupom.usedCount >= cupom.maxUses) {
      return { valido: false, desconto: 0, mensagem: 'Este cupom atingiu o limite de usos.' };
    }

    if (cupom.usedBy.includes(userId)) {
      return { valido: false, desconto: 0, mensagem: 'Você já utilizou este cupom.' };
    }

    let desconto = 0;
    if (cupom.type === 'percent') {
      desconto = (precoOriginal * cupom.value) / 100;
    } else {
      desconto = Math.min(cupom.value, precoOriginal);
    }

    return { valido: true, desconto, mensagem: `Cupom válido! Desconto de R$ ${desconto.toFixed(2)}.`, cupom };
  } catch (err) {
    logger.error(`Erro ao validar cupom: ${err.message}`);
    return { valido: false, desconto: 0, mensagem: 'Erro ao validar cupom.' };
  }
}

/**
 * Registra o uso do cupom após compra aprovada
 */
async function registrarUsoCupom(codigo, userId, guildId) {
  try {
    const code = codigo.toUpperCase();
    const atualizado = await Coupon.findOneAndUpdate(
      {
        code,
        usedBy: { $ne: userId },
        $and: [
          escopoGuild(guildId),
          {
            $or: [
              { maxUses: null },
              { $expr: { $lt: ['$usedCount', '$maxUses'] } },
            ],
          },
        ],
      },
      {
        $push: { usedBy: userId },
        $inc: { usedCount: 1 },
      },
      { new: true }
    );
    if (!atualizado) {
      logger.warn(`Cupom ${codigo} não registrado para ${userId} — duplicata ou limite atingido`);
    }
  } catch (err) {
    logger.error(`Erro ao registrar uso do cupom: ${err.message}`);
  }
}

/**
 * Re-valida o cupom imediatamente antes de gerar o PIX
 */
async function revalidarCupomNaConfirmacao(codigo, userId, guildId) {
  try {
    const cupom = await Coupon.findOne({
      code: codigo.toUpperCase(),
      active: true,
      ...escopoGuild(guildId),
    });
    if (!cupom) return { ok: false, mensagem: 'Cupom não encontrado ou inativo.' };
    if (cupom.expiresAt && new Date() > cupom.expiresAt) {
      return { ok: false, mensagem: 'Este cupom expirou.' };
    }
    if (cupom.maxUses !== null && cupom.usedCount >= cupom.maxUses) {
      return { ok: false, mensagem: 'Este cupom atingiu o limite de usos.' };
    }
    if (cupom.usedBy.includes(userId)) {
      return { ok: false, mensagem: 'Você já utilizou este cupom.' };
    }
    return { ok: true };
  } catch (err) {
    logger.error(`Erro ao revalidar cupom: ${err.message}`);
    return { ok: false, mensagem: 'Erro ao validar cupom.' };
  }
}

/**
 * Cria um novo cupom
 */
async function criarCupom({ code, type, value, expiresAt, maxUses, guildId = null }) {
  try {
    const cupom = new Coupon({ code, type, value, expiresAt, maxUses, guildId });
    await cupom.save();
    return cupom;
  } catch (err) {
    if (err && err.code === 11000) {
      throw new Error(`Já existe um cupom com o código "${code.toUpperCase()}" neste servidor.`);
    }
    logger.error(`Erro ao criar cupom: ${err.message}`);
    throw err;
  }
}

/**
 * Lista cupons do guild + globais
 */
async function listarCupons(guildId) {
  if (!guildId) return Coupon.find().sort({ createdAt: -1 });
  return Coupon.find(escopoGuild(guildId)).sort({ createdAt: -1 });
}

module.exports = { validarCupom, revalidarCupomNaConfirmacao, registrarUsoCupom, criarCupom, listarCupons };
