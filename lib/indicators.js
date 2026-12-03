function sma(valores, periodo) {
  if (valores.length < periodo) return null;
  const tramo = valores.slice(-periodo);
  return tramo.reduce((suma, valor) => suma + valor, 0) / periodo;
}

function calcularRSI(cierres, periodo = 14) {
  if (cierres.length <= periodo) return null;

  let ganancias = 0;
  let perdidas = 0;
  for (let i = 1; i <= periodo; i++) {
    const cambio = cierres[i] - cierres[i - 1];
    if (cambio > 0) ganancias += cambio;
    else perdidas -= cambio;
  }

  let mediaGanancia = ganancias / periodo;
  let mediaPerdida = perdidas / periodo;

  for (let i = periodo + 1; i < cierres.length; i++) {
    const cambio = cierres[i] - cierres[i - 1];
    const ganancia = Math.max(cambio, 0);
    const perdida = Math.max(-cambio, 0);
    mediaGanancia = ((mediaGanancia * (periodo - 1)) + ganancia) / periodo;
    mediaPerdida = ((mediaPerdida * (periodo - 1)) + perdida) / periodo;
  }

  if (mediaPerdida === 0) return 100;
  const fuerzaRelativa = mediaGanancia / mediaPerdida;
  return 100 - (100 / (1 + fuerzaRelativa));
}

function analizarVelas(velas) {
  if (!Array.isArray(velas) || velas.length < 50) {
    return { suficienteHistorial: false };
  }

  const cierres = velas.map((vela) => vela.close);
  const volumenes = velas.map((vela) => vela.volume);
  const ultima = velas[velas.length - 1];
  const volumenMedio20 = sma(volumenes, 20);

  return {
    suficienteHistorial: true,
    cierre: ultima.close,
    rsi14: calcularRSI(cierres, 14),
    sma20: sma(cierres, 20),
    sma50: sma(cierres, 50),
    volumen: ultima.volume,
    volumenMedio20,
    volumenSobreMedia: volumenMedio20 > 0 ? ultima.volume / volumenMedio20 : null
  };
}

module.exports = { sma, calcularRSI, analizarVelas };
