const BASE_URL = "https://api.exchange.coinbase.com";
const GRANULARITY_1H = 3600;
const FOUR_HOURS = 4 * GRANULARITY_1H;

async function obtenerVelas(producto, limite = 200) {
  const url = new URL(`${BASE_URL}/products/${producto}/candles`);
  url.searchParams.set("granularity", String(GRANULARITY_1H));

  const respuesta = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "mi-agente-trading/1.0" }
  });

  if (!respuesta.ok) {
    throw new Error(`Coinbase no ofrece datos para ${producto} (HTTP ${respuesta.status})`);
  }

  const filas = await respuesta.json();
  if (!Array.isArray(filas)) {
    throw new Error(`Respuesta de velas no válida para ${producto}`);
  }

  const ahora = Math.floor(Date.now() / 1000);
  return filas
    .filter((fila) => Array.isArray(fila) && fila.length >= 6 && Number(fila[0]) + GRANULARITY_1H <= ahora)
    .map(([time, low, high, open, close, volume]) => ({
      time: Number(time),
      low: Number(low),
      high: Number(high),
      open: Number(open),
      close: Number(close),
      volume: Number(volume)
    }))
    .filter((vela) => Object.values(vela).every(Number.isFinite))
    .sort((a, b) => a.time - b.time)
    .slice(-limite);
}

function agruparEn4H(velas1H) {
  const grupos = new Map();

  for (const vela of velas1H) {
    const inicio = Math.floor(vela.time / FOUR_HOURS) * FOUR_HOURS;
    if (!grupos.has(inicio)) grupos.set(inicio, []);
    grupos.get(inicio).push(vela);
  }

  return [...grupos.entries()]
    .filter(([, grupo]) => grupo.length === 4)
    .map(([time, grupo]) => ({
      time,
      open: grupo[0].open,
      high: Math.max(...grupo.map((vela) => vela.high)),
      low: Math.min(...grupo.map((vela) => vela.low)),
      close: grupo[grupo.length - 1].close,
      volume: grupo.reduce((total, vela) => total + vela.volume, 0)
    }));
}

async function obtenerPrecioActual(producto) {
  const respuesta = await fetch(`${BASE_URL}/products/${producto}/ticker`, {
    headers: { Accept: "application/json", "User-Agent": "mi-agente-trading/1.0" }
  });

  if (!respuesta.ok) {
    throw new Error(`No se pudo consultar el precio de ${producto} (HTTP ${respuesta.status})`);
  }

  const datos = await respuesta.json();
  const precio = Number(datos.price);
  if (!Number.isFinite(precio) || precio <= 0) {
    throw new Error(`Precio no válido para ${producto}`);
  }
  return precio;
}

async function obtenerPrecioUSDCBitstamp() {
  const respuesta = await fetch("https://www.bitstamp.net/api/v2/ticker/usdcusd/", {
    headers: { Accept: "application/json", "User-Agent": "mi-agente-trading/1.0" }
  });

  if (!respuesta.ok) {
    throw new Error(`No se pudo consultar USDC/USD en Bitstamp (HTTP ${respuesta.status})`);
  }

  const datos = await respuesta.json();
  const precio = Number(datos.last);
  if (!Number.isFinite(precio) || precio <= 0) {
    throw new Error("Bitstamp devolvió un precio USDC/USD no válido");
  }
  return precio;
}

async function obtenerMercado() {
  const activos = {
    BTC: "BTC-USD",
    ETH: "ETH-USD",
    USDC: "USDC-USD"
  };

  const resultado = {};
  for (const [simbolo, producto] of Object.entries(activos)) {
    const velas1H = await obtenerVelas(producto);
    resultado[simbolo] = {
      producto,
      velas1H,
      velas4H: agruparEn4H(velas1H)
    };
  }

  return resultado;
}

module.exports = {
  obtenerVelas,
  agruparEn4H,
  obtenerPrecioActual,
  obtenerPrecioUSDCBitstamp,
  obtenerMercado
};
