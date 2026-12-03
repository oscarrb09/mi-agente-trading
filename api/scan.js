const {
  obtenerVelas,
  agruparEn4H,
  obtenerPrecioUSDCBitstamp
} = require("../lib/market-data");
const { evaluarActivo, evaluarUSDC } = require("../lib/signals");
const { registrarAlertaDiaria } = require("../lib/alert-limit");

async function enviarTelegram(texto) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error("Faltan las variables de Telegram");

  const respuesta = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text: texto })
  });

  if (!respuesta.ok) throw new Error("Telegram no aceptó el mensaje");
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Método no permitido" });
  }

  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.authorization !== `Bearer ${secreto}`) {
    return res.status(401).json({ error: "No autorizado" });
  }

  try {
    const resultados = [];
    let haySenal = false;

    for (const activo of ["BTC", "ETH"]) {
      const producto = `${activo}-USD`;
      try {
        // 240 velas de 1H permiten formar suficientes velas completas de 4H.
        const velas1H = await obtenerVelas(producto, 240);
        const velas4H = agruparEn4H(velas1H);
        const evaluacion = evaluarActivo(velas1H, velas4H);
        resultados.push(`${activo}: ${evaluacion.estado} — ${evaluacion.mensaje}`);
        if (evaluacion.estado === "POSIBLE_CONFIGURACION_ALCISTA") haySenal = true;
      } catch (error) {
        resultados.push(`${activo}: DATOS NO DISPONIBLES — no se pudo verificar el mercado.`);
      }
    }

    try {
      const precioUSDC = await obtenerPrecioUSDCBitstamp();
      const evaluacionUSDC = evaluarUSDC(precioUSDC);
      resultados.push(`USDC: ${evaluacionUSDC.estado} — ${evaluacionUSDC.mensaje} (Bitstamp: ${precioUSDC.toFixed(5)} USD)`);
      if (evaluacionUSDC.estado === "ALERTA_PERDIDA_PARIDAD") haySenal = true;
    } catch (error) {
      resultados.push("USDC: DATOS NO DISPONIBLES — no se pudo verificar USDC/USD en Bitstamp.");
    }

    const encabezado = haySenal ? "🔔 AVISO DE MERCADO (informativo)" : "ℹ️ REVISIÓN DE MERCADO — NO OPERAR";
    const mensaje = [
      encabezado,
      "",
      ...resultados,
      "",
      "BTC y ETH: datos públicos de Coinbase.",
      "USDC: datos públicos de Bitstamp.",
      "Sin operaciones automáticas."
    ].join("\n");

    const permitido = await registrarAlertaDiaria();
    if (!permitido) {
      return res.status(200).json({ ok: true, enviado: false, motivo: "Límite diario de dos mensajes alcanzado." });
    }

    await enviarTelegram(mensaje);
    return res.status(200).json({ ok: true, enviado: true, haySenal });
  } catch (error) {
    console.error("Error en el análisis de mercado:", error.message);
    return res.status(500).json({ error: "No se pudo completar el análisis o enviar el aviso." });
  }
};
