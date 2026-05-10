const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
const axios = require('axios');
const Config = require('../../src/models/Config');

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

passport.use(new DiscordStrategy(
  {
    clientID: process.env.DISCORD_CLIENT_ID,
    clientSecret: process.env.DISCORD_CLIENT_SECRET,
    callbackURL: process.env.DISCORD_CALLBACK_URL,
    scope: ['identify', 'guilds'],
  },
  async (accessToken, refreshToken, profile, done) => {
    try {
      const guildId = process.env.ADMIN_GUILD_ID || process.env.GUILD_ID;
      if (!guildId) return done(null, false, { message: 'ADMIN_GUILD_ID não configurado.' });

      // Verificar se o user é membro e admin do guild via Discord API
      const memberRes = await axios.get(
        `https://discord.com/api/v10/guilds/${guildId}/members/${profile.id}`,
        {
          headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` },
          validateStatus: () => true,
        }
      );

      if (memberRes.status !== 200) {
        return done(null, false, { message: 'Você não é membro deste servidor.' });
      }

      const member = memberRes.data;
      const memberRoles = member.roles || [];

      // Verificar permissão ADMINISTRATOR (bit 0x8) via permissions do guild
      const permRes = await axios.get(
        `https://discord.com/api/v10/guilds/${guildId}`,
        { headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` }, validateStatus: () => true }
      );

      let isAdmin = false;

      if (permRes.status === 200) {
        const guildRoles = permRes.data.roles || [];
        for (const roleId of memberRoles) {
          const role = guildRoles.find((r) => r.id === roleId);
          if (role && (BigInt(role.permissions) & BigInt(0x8)) === BigInt(0x8)) {
            isAdmin = true;
            break;
          }
        }
      }

      // Verificar também contra Config.adminRoleId do MongoDB
      if (!isAdmin) {
        const config = await Config.findOne({ guildId }).select('adminRoleId').lean();
        if (config?.adminRoleId && memberRoles.includes(config.adminRoleId)) {
          isAdmin = true;
        }
      }

      if (!isAdmin) {
        return done(null, false, { message: 'Você não tem permissão de admin neste servidor.' });
      }

      return done(null, {
        id: profile.id,
        username: profile.username,
        avatar: profile.avatar
          ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
          : `https://cdn.discordapp.com/embed/avatars/0.png`,
        isAdmin: true,
        guildId,
      });
    } catch (err) {
      return done(err);
    }
  }
));
