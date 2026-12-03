
module.exports = async (req, res) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return res.status(500).json({
      error: "Faltan las variables de Telegram"
    });
  }

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: "✅ ¡Conexión de prueba correcta! El agente BTC/ETH ya puede comunicarse con Telegram."
        })
      }
    );

    const result = await response.json();

    return res.status(response.ok ? 200 : 502).json(result);
  } catch (error) {
    return res.status(500).json({
      error: "No se pudo contactar con Telegram"
    });
  }
};
