const SCRIPT = [
  "local actual = tonumber(redis.call('GET', KEYS[1]) or '0')",
  "if actual >= 2 then return 0 end",
  "local nuevo = redis.call('INCR', KEYS[1])",
  "if nuevo == 1 then redis.call('EXPIRE', KEYS[1], 172800) end",
  "return nuevo"
].join("\n");

function fechaMadrid() {
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const valores = Object.fromEntries(
    partes.filter((parte) => parte.type !== "literal").map((parte) => [parte.type, parte.value])
  );

  return `${valores.year}-${valores.month}-${valores.day}`;
}

async function registrarAlertaDiaria() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error("Faltan las variables de conexión con Redis");
  }

  const clave = `trading:alertas:${fechaMadrid()}`;
  const respuesta = await fetch(url.replace(/\/$/, ""), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(["EVAL", SCRIPT, 1, clave])
  });

  const datos = await respuesta.json();

  if (!respuesta.ok || datos.error) {
    throw new Error("No se pudo actualizar el límite diario en Redis");
  }

  return Number(datos.result) > 0;
}

module.exports = { registrarAlertaDiaria };
