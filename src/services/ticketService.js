const {
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  StringSelectMenuBuilder,
} = require('discord.js');
const { v4: uuidv4 } = require('uuid');
const Ticket = require('../models/Ticket');
const Config = require('../models/Config');
const FAQ = require('../models/FAQ');
const logger = require('./logService');
const { enviarLogCanal } = require('./logService');
const { gerarTranscriptHTML } = require('./transcriptService');
const { embedTicketAberto, embedLogTicketFechado, embedErro, embedDMFechamento } = require('../utils/embeds');
const { TICKET_CHANNEL_PREFIX } = require('../config/constants');

/**
 * Encontra a primeira categoria de ticket com espaço disponível (< 50 canais).
 * Percorre ticketCategoryIds em ordem — sempre prefere a categoria 1.
 */
async function encontrarCategoriaDisponivel(guild, config) {
  const ids = config.ticketCategoryIds?.length
    ? config.ticketCategoryIds
    : config.ticketCategoryId ? [config.ticketCategoryId] : [];

  for (const categoryId of ids) {
    const categoria = await guild.channels.fetch(categoryId).catch(() => null);
    if (!categoria) continue;
    const total = guild.channels.cache.filter((c) => c.parentId === categoryId).size;
    if (total < 50) return categoria;
  }
  return null;
}

/**
 * Abre um novo ticket para o usuário
 */
async function abrirTicket(interaction, categoria) {
  try {
    const { guild, user } = interaction;

    // Verificar se já tem ticket aberto
    const ticketAberto = await Ticket.findOne({
      userId: user.id,
      status: 'open',
    });

    if (ticketAberto) {
      const canalExistente = await guild.channels.fetch(ticketAberto.channelId).catch(() => null);
      if (canalExistente) {
        return interaction.reply({
          embeds: [embedErro(`Você já possui um ticket aberto em ${canalExistente}!`)],
          ephemeral: true,
        });
      } else {
        // Canal foi deletado manualmente
        ticketAberto.status = 'closed';
        ticketAberto.closedAt = new Date();
        await ticketAberto.save();
      }
    }

    const config = await Config.findOne({ guildId: guild.id });
    const categoriaDestino = config ? await encontrarCategoriaDisponivel(guild, config) : null;

    if (!categoriaDestino) {
      return interaction.reply({
        embeds: [embedErro('Nenhuma categoria de tickets disponível. Avise um administrador.')],
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    // Criar canal do ticket
    const permissoes = [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
    ];

    if (config.staffRoleId) {
      permissoes.push({
        id: config.staffRoleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels,
        ],
      });
    }

    const canal = await guild.channels.create({
      name: `${TICKET_CHANNEL_PREFIX}-${categoria}-${user.username}`,
      type: ChannelType.GuildText,
      parent: categoriaDestino.id,
      permissionOverwrites: permissoes,
      topic: `Ticket de ${user.tag} | Categoria: ${categoria}`,
    });

    // Criar ticket no banco
    const ticketId = uuidv4();
    const ticket = new Ticket({
      ticketId,
      userId: user.id,
      channelId: canal.id,
      guildId: guild.id,
      category: categoria,
      status: 'open',
    });
    await ticket.save();

    // Enviar embed de boas-vindas
    const botaoFechar = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket_fechar_${ticketId}`)
        .setLabel('🔒 Fechar Ticket')
        .setStyle(ButtonStyle.Danger)
    );

    await canal.send({
      content: `<@${user.id}>`,
      embeds: [embedTicketAberto(`<@${user.id}>`, categoria)],
      components: [botaoFechar],
    });

    // Enviar dropdown de FAQs se houver cadastradas
    const faqs = await FAQ.find({ guildId: guild.id, active: true }).sort({ position: 1 }).limit(24);
    if (faqs.length > 0) {
      const opcoes = faqs.map((f) => ({
        label: f.question.slice(0, 100),
        value: f._id.toString(),
        emoji: '❓',
      }));
      opcoes.push({ label: '💬 Outra dúvida', value: 'outra_duvida', description: 'Aguardar atendimento da equipe', emoji: '💬' });

      const select = new StringSelectMenuBuilder()
        .setCustomId(`faq_select_${ticketId}`)
        .setPlaceholder('Selecione sua dúvida para receber resposta imediata')
        .addOptions(opcoes);

      await canal.send({
        embeds: [{
          color: 0x6D28D9,
          title: '❓  Perguntas Frequentes',
          description: '> Selecione abaixo se sua dúvida está listada — o bot responde **na hora**!\n> Se não encontrar, escolha **💬 Outra dúvida** e aguarde nossa equipe.',
        }],
        components: [new ActionRowBuilder().addComponents(select)],
      });
    }

    await interaction.editReply({
      embeds: [{ color: 0x57F287, description: `✅ Ticket aberto em ${canal}!` }],
    });

    logger.info(`Ticket aberto | ID: ${ticketId} | Usuário: ${user.tag} | Categoria: ${categoria}`);
  } catch (err) {
    logger.error(`Erro ao abrir ticket: ${err.message}`);
    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        embeds: [embedErro('Erro ao abrir ticket.')],
        ephemeral: true,
      });
    } else {
      await interaction.editReply({
        embeds: [embedErro('Erro ao abrir ticket.')],
      });
    }
  }
}

/**
 * Fecha um ticket e gera o transcript
 */
async function fecharTicket(interaction, ticketId, client) {
  try {
    const ticket = await Ticket.findOne({ ticketId });
    if (!ticket || ticket.status === 'closed') {
      return interaction.reply({
        embeds: [embedErro('Ticket não encontrado ou já fechado.')],
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    // Coletar mensagens do canal
    const canal = interaction.channel;
    let todasMensagens = [];
    let lastId = null;

    // Buscar todas as mensagens em lotes de 100
    while (true) {
      const opcoes = { limit: 100 };
      if (lastId) opcoes.before = lastId;

      const lote = await canal.messages.fetch(opcoes);
      if (lote.size === 0) break;

      todasMensagens.push(...lote.values());
      lastId = lote.last().id;

      if (lote.size < 100) break;
    }

    // Ordenar do mais antigo ao mais recente
    todasMensagens.reverse();

    // Salvar mensagens no ticket
    ticket.messages = todasMensagens.map((msg) => ({
      authorId: msg.author.id,
      authorTag: msg.author.tag,
      authorAvatar: msg.author.displayAvatarURL({ size: 64 }),
      content: msg.content || (msg.embeds.length ? '[Embed]' : '[Arquivo]'),
      timestamp: msg.createdAt,
    }));

    ticket.status = 'closed';
    ticket.closedAt = new Date();
    ticket.closedBy = interaction.user.id;
    ticket.closedReason = 'manual';
    ticket.closedAtTimestamp = new Date();

    // Gerar transcript HTML
    const caminhoTranscript = await gerarTranscriptHTML(ticket);
    ticket.transcriptPath = caminhoTranscript;
    await ticket.save();

    // DM imediata ao cliente
    await enviarDMFechamento(client, ticket);

    // Enviar log com transcript
    const embedLog = embedLogTicketFechado(ticket, interaction.user.tag);
    const arquivo = new AttachmentBuilder(caminhoTranscript, {
      name: `ticket-${ticketId}.html`,
    });

    await enviarLogCanal(client, interaction.guildId, embedLog, arquivo, 'ticket');

    await interaction.editReply({
      embeds: [{ color: 0x57F287, description: '✅ Ticket fechado e transcript gerado com sucesso.' }],
    });

    // Deletar canal após 5 segundos
    setTimeout(() => canal.delete('Ticket fechado').catch(() => {}), 5000);

    logger.info(`Ticket fechado | ID: ${ticketId} | Por: ${interaction.user.tag}`);
  } catch (err) {
    logger.error(`Erro ao fechar ticket ${ticketId}: ${err.message}`);
    if (interaction.deferred) {
      await interaction.editReply({ embeds: [embedErro('Erro ao fechar o ticket.')] });
    }
  }
}

/**
 * Fecha um ticket automaticamente (sem interaction — chamado pelo cron)
 * @param {string} motivo - 'auto-inatividade' | 'auto-faq' | 'auto-sem-atividade'
 */
async function fecharTicketAuto(client, ticket, motivo = 'auto-inatividade') {
  try {
    // Marcar como fechado ANTES de qualquer operação externa para evitar
    // que o cron repita o fechamento caso guild/canal não estejam acessíveis
    ticket.status = 'closed';
    ticket.closedAt = new Date();
    ticket.closedBy = client.user.id;
    ticket.closedReason = motivo;
    ticket.closedAtTimestamp = new Date();
    await ticket.save();

    const guild = await client.guilds.fetch(ticket.guildId).catch(() => null);
    if (!guild) return;

    const canal = await guild.channels.fetch(ticket.channelId).catch(() => null);

    // Coletar mensagens para transcript
    let todasMensagens = [];
    if (canal) {
      let lastId = null;
      while (true) {
        const opcoes = { limit: 100 };
        if (lastId) opcoes.before = lastId;
        const lote = await canal.messages.fetch(opcoes);
        if (lote.size === 0) break;
        todasMensagens.push(...lote.values());
        lastId = lote.last().id;
        if (lote.size < 100) break;
      }
      todasMensagens.reverse();
    }

    ticket.messages = todasMensagens.map((msg) => ({
      authorId: msg.author.id,
      authorTag: msg.author.tag,
      authorAvatar: msg.author.displayAvatarURL({ size: 64 }),
      content: msg.content || (msg.embeds.length ? '[Embed]' : '[Arquivo]'),
      timestamp: msg.createdAt,
    }));

    const caminhoTranscript = await gerarTranscriptHTML(ticket);
    ticket.transcriptPath = caminhoTranscript;
    await ticket.save();

    // DM imediata ao cliente
    await enviarDMFechamento(client, ticket);

    // Log
    const embedLog = embedLogTicketFechado(ticket, `Auto-fechamento (${motivo})`);
    const { AttachmentBuilder } = require('discord.js');
    const arquivo = new AttachmentBuilder(caminhoTranscript, { name: `ticket-${ticket.ticketId}.html` });
    await enviarLogCanal(client, ticket.guildId, embedLog, arquivo, 'ticket');

    // Fechar canal
    if (canal) {
      const descricaoMotivo = {
        'auto-aguardando-admin': 'inatividade de 24h sem nova resposta do cliente.',
        'auto-aguardando-cliente': 'inatividade de 12h sem resposta do cliente.',
        'auto-faq': 'inatividade de 6h após seleção do FAQ.',
        'auto-sem-atividade': 'inatividade de 6h sem nenhuma mensagem.',
        'auto-inatividade': 'inatividade no ticket.',
      }[motivo] || 'inatividade no ticket.';
      await canal.send({
        embeds: [{
          color: 0xED4245,
          description: `🔒 **Ticket fechado automaticamente** por ${descricaoMotivo}`,
        }],
      }).catch(() => {});
      setTimeout(() => canal.delete('Auto-fechamento por inatividade').catch(() => {}), 5000);
    }

    logger.info(`Ticket auto-fechado por inatividade | ID: ${ticket.ticketId}`);
  } catch (err) {
    logger.error(`Erro ao auto-fechar ticket ${ticket.ticketId}: ${err.message}`);
  }
}

/**
 * Abre um ticket automaticamente via DM (botão "Tive um Problema" na confirmação de entrega)
 */
async function abrirTicketDM(client, order) {
  try {
    const guild = await client.guilds.fetch(order.guildId).catch(() => null);
    if (!guild) return;

    const config = await Config.findOne({ guildId: order.guildId });
    const categoriaDestino = config ? await encontrarCategoriaDisponivel(guild, config) : null;
    if (!categoriaDestino) return;

    const membro = await guild.members.fetch(order.userId).catch(() => null);
    if (!membro) return;

    const permissoes = [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: order.userId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
    ];
    if (config.staffRoleId) {
      permissoes.push({
        id: config.staffRoleId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels],
      });
    }

    const canal = await guild.channels.create({
      name: `${TICKET_CHANNEL_PREFIX}-problema-${membro.user.username}`,
      type: ChannelType.GuildText,
      parent: categoriaDestino.id,
      permissionOverwrites: permissoes,
      topic: `Problema na entrega | ${order.productName} | ${order.userId}`,
    });

    const ticketId = uuidv4();
    const ticket = new Ticket({
      ticketId,
      userId: order.userId,
      channelId: canal.id,
      guildId: guild.id,
      category: 'compra',
      status: 'open',
    });
    await ticket.save();

    const botaoFechar = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket_fechar_${ticketId}`)
        .setLabel('🔒 Fechar Ticket')
        .setStyle(ButtonStyle.Danger)
    );

    await canal.send({
      content: `<@${order.userId}>${config.staffRoleId ? ` <@&${config.staffRoleId}>` : ''}`,
      embeds: [{
        color: 0xED4245,
        title: '⚠️ Problema na Entrega',
        description:
          `> ${membro} relatou um problema no recebimento do produto.\n\n` +
          `**Produto:** ${order.productName}\n` +
          `**Pedido:** #${order.orderId.slice(0, 8).toUpperCase()}\n\n` +
          `Descreva o problema aqui e nossa equipe irá te ajudar!`,
        footer: { text: `🏪 Baliz Store • Ticket aberto automaticamente` },
      }],
      components: [botaoFechar],
    });

    // Avisar o cliente via DM
    await client.users.fetch(order.userId)
      .then(u => u.send({ embeds: [{ color: 0x57F287, description: `✅ Ticket aberto em **${guild.name}**! Acesse o servidor para continuar o atendimento.` }] }))
      .catch(() => {});

    logger.info(`Ticket de problema na entrega aberto | Pedido: ${order.orderId} | Canal: ${canal.id}`);
  } catch (err) {
    logger.error(`Erro ao abrir ticket via DM para pedido ${order.orderId}: ${err.message}`);
  }
}

/**
 * Envia DM imediata ao cliente informando o fechamento do ticket
 */
async function enviarDMFechamento(client, ticket) {
  try {
    const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
    const usuario = await client.users.fetch(ticket.userId).catch(() => null);
    if (!usuario) return;

    const botao = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket_novo_dm_${ticket.ticketId}`)
        .setLabel('🎫 Abrir Novo Ticket')
        .setStyle(ButtonStyle.Primary)
    );

    await usuario.send({ embeds: [embedDMFechamento(ticket)], components: [botao] }).catch(() => {});
  } catch (err) {
    logger.error(`Erro ao enviar DM de fechamento para ticket ${ticket.ticketId}: ${err.message}`);
  }
}

/**
 * Abre um ticket de suporte direto a partir de um userId+guildId (sem order)
 * Usado nos fluxos de follow-up pós-ticket
 */
async function abrirTicketSuporte(client, userId, guildId) {
  try {
    const guild = await client.guilds.fetch(guildId).catch(() => null);
    if (!guild) return;

    const config = await Config.findOne({ guildId });
    const categoriaDestino = config ? await encontrarCategoriaDisponivel(guild, config) : null;
    if (!categoriaDestino) return;

    const membro = await guild.members.fetch(userId).catch(() => null);
    if (!membro) return;

    const permissoes = [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: userId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
      },
    ];
    if (config.staffRoleId) {
      permissoes.push({
        id: config.staffRoleId,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels],
      });
    }

    const canal = await guild.channels.create({
      name: `${TICKET_CHANNEL_PREFIX}-suporte-${membro.user.username}`,
      type: ChannelType.GuildText,
      parent: categoriaDestino.id,
      permissionOverwrites: permissoes,
      topic: `Ticket de suporte | Follow-up pós-atendimento | ${userId}`,
    });

    const ticketId = uuidv4();
    const ticket = new Ticket({
      ticketId,
      userId,
      channelId: canal.id,
      guildId,
      category: 'suporte',
      status: 'open',
    });
    await ticket.save();

    const botaoFechar = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ticket_fechar_${ticketId}`)
        .setLabel('🔒 Fechar Ticket')
        .setStyle(ButtonStyle.Danger)
    );

    await canal.send({
      content: `<@${userId}>${config.staffRoleId ? ` <@&${config.staffRoleId}>` : ''}`,
      embeds: [embedTicketAberto(`<@${userId}>`, 'suporte')],
      components: [botaoFechar],
    });

    await client.users.fetch(userId)
      .then(u => u.send({ embeds: [{ color: 0x57F287, description: `✅ Ticket aberto em **${guild.name}**! Acesse o servidor para continuar.` }] }))
      .catch(() => {});

    logger.info(`Ticket de suporte follow-up aberto | Usuário: ${userId} | Canal: ${canal.id}`);
    return canal;
  } catch (err) {
    logger.error(`Erro ao abrir ticket de suporte para ${userId}: ${err.message}`);
  }
}

module.exports = { abrirTicket, fecharTicket, fecharTicketAuto, abrirTicketDM, enviarDMFechamento, abrirTicketSuporte };
