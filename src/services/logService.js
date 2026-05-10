const { createLogger, format, transports } = require('winston');
const path = require('path');

// Logger principal com Winston
const logger = createLogger({
  level: 'info',
  format: format.combine(
    format.timestamp({ format: 'DD/MM/YYYY HH:mm:ss' }),
    format.printf(({ timestamp, level, message }) => {
      return `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    })
  ),
  transports: [
    // Log no console
    new transports.Console({
      format: format.combine(format.colorize(), format.simple()),
    }),
    // Log em arquivo (erros)
    new transports.File({
      filename: path.join('logs', 'error.log'),
      level: 'error',
    }),
    // Log em arquivo (tudo)
    new transports.File({
      filename: path.join('logs', 'combined.log'),
    }),
  ],
});

/**
 * Envia um embed de log para o canal configurado no servidor
 * @param {Client} client
 * @param {string} guildId
 * @param {EmbedBuilder} embed
 * @param {AttachmentBuilder|null} anexo
 * @param {'ticket'|'cart'|'geral'} tipo - tipo de log para rotear ao canal correto
 */
async function enviarLogCanal(client, guildId, embed, anexo = null, tipo = 'geral') {
  try {
    const Config = require('../models/Config');
    const config = await Config.findOne({ guildId });
    if (!config) return;

    // Rotear para o canal correto por tipo
    let channelId = null;
    if (tipo === 'ticket')    channelId = config.logTicketChannelId || config.logChannelId;
    else if (tipo === 'cart') channelId = config.logCartChannelId   || config.logChannelId;
    else                      channelId = config.logChannelId;

    if (!channelId) return;

    const canal = await client.channels.fetch(channelId).catch(() => null);
    if (!canal) return;

    const payload = { embeds: [embed] };
    if (anexo) payload.files = [anexo];

    await canal.send(payload);
  } catch (err) {
    logger.error(`Falha ao enviar log no canal: ${err.message}`);
  }
}

module.exports = logger;
module.exports.enviarLogCanal = enviarLogCanal;
