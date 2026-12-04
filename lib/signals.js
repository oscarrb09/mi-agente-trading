const { analizarVelas } = require("./indicators");

function evaluarActivo(velas1H, velas4H) {
  const h1 = analizarVelas(velas1H);
  const h4 = analizarVelas(velas4H);

  if (!h1.suficienteHistorial || !h4.suficienteHistorial) {
    return {
      estado: "DATOS_INSUFICIENTES",
      mensaje: "No hay suficiente historial para evaluar 1H y 4H.",
      indicadores: { h1, h4 },
      filtros: null
    };
  }

  const tendencia1H = h1.cierre > h1.sma20 && h1.sma20 > h1.sma50;
  const tendencia4H = h4.cierre > h4.sma20 && h4.sma20 > h4.sma50;
  const rsi1H = h1.rsi14 >= 50 && h1.rsi14 <= 68;
  const rsi4H = h4.rsi14 >= 50 && h4.rsi14 <= 68;
  const volumen1H = h1.volumenSobreMedia !== null && h1.volumenSobreMedia >= 1.2;

  const filtros = { tendencia1H, tendencia4H, rsi1H, rsi4H, volumen1H };
  const todosCumplen = Object.values(filtros).every(Boolean);

  if (todosCumplen) {
    return {
      estado: "POSIBLE_CONFIGURACION_ALCISTA",
      mensaje: "Confluencia alcista detectada en 1H y 4H. Es una señal informativa, no una orden.",
      indicadores: { h1, h4 },
      filtros
    };
  }

  return {
    estado: "NO_OPERAR",
    mensaje: "No se cumplen todos los filtros de confirmación.",
    indicadores: { h1, h4 },
    filtros
  };
}

function evaluarUSDC(precio) {
  if (!Number.isFinite(precio) || precio <= 0) {
    return { estado: "DATOS_NO_DISPONIBLES", mensaje: "No se pudo verificar el precio de USDC." };
  }

  if (precio < 0.99) {
    return {
      estado: "ALERTA_PERDIDA_PARIDAD",
      mensaje: `USDC cotiza a ${precio.toFixed(4)} USD, por debajo del umbral de 0,99 USD.`
    };
  }

  return {
    estado: "PARIDAD_ESTABLE",
    mensaje: `USDC cotiza a ${precio.toFixed(4)} USD; no ha cruzado el umbral de 0,99 USD.`
  };
}

module.exports = { evaluarActivo, evaluarUSDC };
