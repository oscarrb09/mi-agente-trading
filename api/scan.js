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

function numero(valor, decimales = 2) {
  if (!Number.isFinite(valor)) return "n/d";
  return new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales
  }).format(valor);
}

function estadoFiltro(cumple) {
  return cumple ? "OK" : "NO CUMPLE";
}

function resumenTemporalidad(nombre, datos, unidadVolumen) {
  if (!datos || !datos.suficienteHistorial) {
    return `${nombre}: datos insuficientes.`;
  }

  const ratio = datos.volumenSobreMedia === null
    ? "n/d"
    : `${numero(datos.volumenSobreMedia, 2)}x la media`;

  return [
    `${nombre} (última vela cerrada):`,
    `  Cierre: ${numero(datos.cierre)} USD`,
    `  RSI 14: ${numero(datos.rsi14, 2)}`,
    `  SMA 20: ${numero(datos.sma20)} USD`,
    `  SMA 50: ${numero(datos.sma50)} USD`,
    `  Volumen: ${numero(datos.volumen, 4)} ${unidadVolumen} (media 20: ${numero(datos.volumenMedio20, 4)}; ${ratio})`
  ].join("\n");
}

function resumenActivo(activo, evaluacion) {
  if (!evaluacion.indicadores || !evaluacion.indicadores.h1 || !evaluacion.indicadores.h4) {
    return `${activo}: ${evaluacion.estado} — ${evaluacion.mensaje}`;
  }

  const { h1, h4 } = evaluacion.indicadores;
  if (!h1.suficienteHistorial || !h4.suficienteHistorial || !evaluacion.filtros) {
    return [
      `${activo}: ${evaluacion.estado} — ${evaluacion.mensaje}`,
      resumenTemporalidad("1H", h1, activo),
      resumenTemporalidad("4H", h4, activo)
    ].join("\n");
  }

  const f = evaluacion.filtros;
  return [
    `${activo}: ${evaluacion.estado} — ${evaluacion.mensaje}`,
    resumenTemporalidad("1H", h1, activo),
    resumenTemporalidad("4H", h4, activo),
    "Filtros:",
    `  Tendencia 1H (cierre > SMA20 > SMA50): ${estadoFiltro(f.tendencia1H)}`,
    `  Tendencia 4H (cierre > SMA20 > SMA50): ${estadoFiltro(f.tendencia4H)}`,
    `  RSI 1H entre 50 y 68: ${estadoFiltro(f.rsi1H)}`,
    `  RSI 4H entre 50 y 68: ${estadoFiltro(f.rsi4H)}`,
    `  Volumen 1H >= 1,2x la media: ${estadoFiltro(f.volumen1H)}`,
    "  Nota: el volumen 4H se muestra como información; el filtro actual solo usa volumen 1H."
  ].join("\n");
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
        resultados.push(resumenActivo(activo, evaluacion));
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
