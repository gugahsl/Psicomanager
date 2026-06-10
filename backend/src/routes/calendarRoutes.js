const express = require('express');
const router = express.Router();
const calendarService = require('../services/calendarService');

// Middleware fake de autênticação: como é um redirect OAuth, 
// o frontend precisará passar o ID do usuário de alguma forma (ex: via query param ou cookie)
// Para simplificar a integração de demonstração, vamos simular que o admin (psicologo logado) é o solicitante,
// recebendo o ID na query string e passando como state.
// Em um sistema real seguro, usaríamos uma sessão em cookie para lembrar quem iniciou o fluxo.

// Rota para iniciar o fluxo OAuth
router.get('/auth', (req, res) => {
  const userId = req.query.userId;
  if (!userId) {
    return res.status(400).send('Falta userId na requisição para vincular a conta.');
  }

  const url = calendarService.getAuthUrl();
  // Anexa o userId no parametro state para recuperar no callback
  const authUrlWithState = url + `&state=${userId}`;
  res.redirect(authUrlWithState);
});

// Rota de callback que o Google chama após o usuário aprovar/recusar
router.get('/callback', async (req, res) => {
  const code = req.query.code;
  const userId = req.query.state;

  if (!code || !userId) {
    return res.status(400).send('Dados inválidos do Google.');
  }

  try {
    const success = await calendarService.handleCallback(code, userId);
    if (success) {
      res.send(`
        <html>
        <head><title>Sucesso</title></head>
        <body style="font-family:sans-serif; text-align:center; padding: 50px;">
          <h2>Google Agenda vinculada com sucesso!</h2>
          <p>Você já pode fechar esta janela e voltar ao PsicoManager.</p>
          <script>setTimeout(() => window.close(), 3000);</script>
        </body>
        </html>
      `);
    } else {
      res.send('A conta foi vinculada, mas o Google não enviou o refresh_token (talvez você já tenha vinculado antes). Para forçar, revogue o acesso da sua conta Google e tente novamente.');
    }
  } catch (err) {
    console.error('Callback error:', err);
    res.status(500).send('Erro ao vincular conta: ' + err.message);
  }
});

module.exports = router;
