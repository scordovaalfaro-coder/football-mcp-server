import { access, mkdir, writeFile } from 'node:fs/promises';

class CaptureError extends Error {}
const usage = 'Uso: npm run grabar -- fixture <id> | h2h <a> <b> | last <equipo> | injuries <partido>';

function id(value: string | undefined): number {
  if (!value || !/^[1-9]\d*$/.test(value)) throw new CaptureError(usage);
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new CaptureError('El ID debe ser un entero positivo seguro.');
  return result;
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  let endpoint: string;
  let filename: string;
  let parameters: Record<string, string>;
  if (command === 'h2h' && args.length === 2) {
    const [a, b] = [id(args[0]), id(args[1])].sort((x, y) => x - y);
    if (a === b) throw new CaptureError('H2H necesita dos equipos diferentes.');
    const pair = `${a}-${b}`;
    endpoint = '/fixtures/headtohead'; parameters = { h2h: pair }; filename = `h2h-${pair}.json`;
  } else if (['fixture', 'last', 'injuries'].includes(command ?? '') && args.length === 1) {
    const value = String(id(args[0]));
    endpoint = command === 'injuries' ? '/injuries' : '/fixtures';
    parameters = command === 'fixture' ? { id: value }
      : command === 'last' ? { team: value, last: '20' } : { fixture: value };
    filename = `${command}-${value}.json`;
  } else throw new CaptureError(usage);

  if (typeof process.loadEnvFile !== 'function') {
    throw new CaptureError('Se necesita Node 20.12 o superior para leer .env.');
  }
  try { process.loadEnvFile(); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new CaptureError('No se pudo leer .env.');
    console.info('No existe .env en la carpeta actual. Crea uno desde .env.example o configura las variables del entorno.');
  }
  const key = process.env.API_FOOTBALL_KEY?.trim();
  if (!key || key === '<tu-clave>') throw new CaptureError('Falta API_FOOTBALL_KEY: configura tu clave en .env sin compartirla.');
  if (/[\r\n]/.test(key)) throw new CaptureError('API_FOOTBALL_KEY tiene un formato inválido.');
  let base: URL;
  try { base = new URL(process.env.API_FOOTBALL_BASE_URL || 'https://v3.football.api-sports.io'); }
  catch { throw new CaptureError('API_FOOTBALL_BASE_URL no es una URL válida.'); }
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || !['', '/'].includes(base.pathname)) {
    throw new CaptureError('La URL del proveedor debe ser un origen HTTPS sin credenciales, ruta, query ni fragmento.');
  }
  const url = new URL(endpoint, base);
  for (const [name, value] of Object.entries(parameters)) url.searchParams.set(name, value);
  const destination = new URL(`../tests/fixtures/real/${filename}`, import.meta.url);
  try {
    await access(destination);
    throw new CaptureError('La captura ya existe. Renómbrala o muévela antes de repetir para no sobrescribirla.');
  } catch (error) {
    if (error instanceof CaptureError) throw error;
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new CaptureError('No se pudo comprobar la ruta de captura.');
  }

  let response: Response;
  try {
    // Una sola petición; no seguir redirecciones que pudieran reenviar la clave.
    response = await fetch(url, { headers: { 'x-apisports-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000), redirect: 'error' });
  } catch { throw new CaptureError('No se pudo obtener respuesta del proveedor (red, timeout o redirección). No se guardó nada.'); }

  let body: unknown;
  try { body = await response.json(); }
  catch { throw new CaptureError('El proveedor no devolvió JSON. No se guardó nada.'); }
  const text = JSON.stringify(body, null, 2);
  const secrets = [key, JSON.stringify(key).slice(1, -1), encodeURIComponent(key)];
  if (secrets.some(secret => text.includes(secret))) {
    throw new CaptureError('La respuesta contiene la clave del proveedor. Se rechazó la captura y no se imprimió el contenido.');
  }
  await mkdir(new URL('.', destination), { recursive: true });
  // wx evita también sobrescribir si otra ejecución creó el archivo mientras se consultaba.
  await writeFile(destination, `${text}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  const quota = response.headers.get('x-ratelimit-requests-remaining');
  const errors = body !== null && typeof body === 'object' && 'errors' in body ? body.errors : undefined;
  const hasErrors = Array.isArray(errors) ? errors.length > 0
    : errors !== null && typeof errors === 'object' ? Object.keys(errors).length > 0 : Boolean(errors);
  console.info(`Guardado tests/fixtures/real/${filename} (HTTP ${response.status}).`);
  console.info(`Peticiones restantes hoy: ${quota !== null && /^\d{1,12}$/.test(quota) ? quota : 'no informado'}.`);
  console.info(`errors contiene datos: ${hasErrors ? 'sí' : 'no'}. Se guarda también un errors.plan para poder revisarlo.`);
  console.info('Revisa la respuesta y los términos de uso del proveedor antes de publicarla.');
}

main().catch((error: unknown) => {
  // No mostrar errores ajenos: su mensaje podría contener URL, cabeceras o claves.
  console.error(error instanceof CaptureError ? error.message : 'No se pudo completar la captura. No se mostrarán detalles potencialmente sensibles.');
  process.exitCode = 1;
});
