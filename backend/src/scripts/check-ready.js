const base = process.argv[2];
if (!base) throw Error("Informe a URL HTTPS ou local do ambiente a liberar.");

const endpoint = new URL("/api/health", base);
let ready = false;
for (let attempt = 0; attempt < 30; attempt += 1) {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(3000), redirect: "error" });
    if (response.ok && (await response.json()).bootstrap?.ready === true) {
      ready = true;
      break;
    }
  } catch {
    // A URL pode ainda não responder enquanto a instância inicia.
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
if (!ready) throw Error("Bootstrap não ficou pronto. Interrompa a promoção da versão.");
console.log("Bootstrap pronto.");
