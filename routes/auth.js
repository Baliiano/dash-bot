const express = require('express');
const passport = require('passport');
const router = express.Router();

router.get('/discord', passport.authenticate('discord'));

router.get('/callback', passport.authenticate('discord', {
  failureRedirect: '/?erro=acesso_negado',
}), (req, res) => {
  res.redirect('/dashboard');
});

router.get('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy(() => res.redirect('/'));
  });
});

module.exports = router;
