
const TelegramBot = require("node-telegram-bot-api");

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

if (!TOKEN || !CHAT_ID) {
  throw new Error("Faltan las variables secretas de Telegram");
}

const bot = new TelegramBot(TOKEN, { polling: false });

async function enviarMensaje(texto) {
  await bot.sendMessage(CHAT_ID, texto);
}

async function iniciar() {
  await enviarMensaje(
    "🤖 Agente de trading BTC/ETH iniciado.\n\n" +
    "Modo: solo alertas, sin operaciones automáticas.\n" +
    "Mercados: BTC y ETH.\n" +
    "Estado: conectado a Telegram."
  );
}

iniciar().catch(console.error);
