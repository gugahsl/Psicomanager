// emailService.js - Servico de envio de e-mails usando Nodemailer com fallback Ethereal
const nodemailer = require('nodemailer');
require('dotenv').config();

let transporter = null;

async function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && port && user && pass) {
    transporter = nodemailer.createTransport({
      host,
      port: parseInt(port) || 587,
      secure: parseInt(port) === 465,
      auth: { user, pass }
    });
    console.log('[EmailService] Transmissor SMTP real configurado.');
  } else {
    console.log('[EmailService] SMTP real nao configurado. Criando conta Ethereal temporaria...');
    try {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass
        }
      });
      console.log(`[EmailService] Transmissor Ethereal criado. Usuario: ${testAccount.user}`);
    } catch (err) {
      console.error('[EmailService] Falha ao criar conta Ethereal:', err.message);
      throw err;
    }
  }

  return transporter;
}

/**
 * Envia um e-mail formatado.
 */
async function sendEmail({ to, subject, html }) {
  try {
    const client = await getTransporter();
    const from = process.env.SMTP_FROM || '"PsicoManager Clinic" <lembretes@psicomanager.com>';

    const info = await client.sendMail({
      from,
      to,
      subject,
      html
    });

    console.log(`[EmailService] E-mail enviado com sucesso para ${to}. ID: ${info.messageId}`);

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`\n=============================================================`);
      console.log(`📧 [Ethereal Mail Preview URL]: ${previewUrl}`);
      console.log(`=============================================================\n`);
      return { success: true, messageId: info.messageId, previewUrl };
    }

    return { success: true, messageId: info.messageId };
  } catch (err) {
    console.error('[EmailService] Erro ao enviar e-mail:', err.message);
    throw err;
  }
}

module.exports = { sendEmail };
