#!/usr/bin/env node
// Мост между Claude (Desktop / Code) и сайтом «Диафильм». Без зависимостей.
// Читает JSON-RPC со стандартного входа, пересылает его на /claude-mcp и добавляет
// инструмент upload_image_file (читает картинку с диска).
//
// Главное правило: при любой ошибке мост не выходит молча, а отвечает понятным
// текстом на русском. Claude показывает человеку именно текст ответа, а то, что
// процесс пишет в stderr, обычно не видно.
import readline from 'node:readline';
import {readFile, stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {extname, resolve} from 'node:path';

const MAX_IMAGE = 6 * 1024 * 1024;
const TIMEOUT_MS = Number(process.env.DIAFILM_TIMEOUT_MS) || 60000;
const IMAGE_TYPES = ['.png', '.jpg', '.jpeg', '.webp'];
const REDO = 'Подключите сервер заново по инструкции START.md (шаг 3).';

// Ошибка, текст которой можно показывать человеку как есть.
class UserError extends Error {}

// ---------- Настройка: адрес и ключ ----------

function readSetup() {
  const clean = v => (v || '').trim().replace(/^["']+|["']+$/g, '').trim();
  const rawUrl = clean(process.env.DIAFILM_URL);
  const token = clean(process.env.DIAFILM_TOKEN);

  if (!rawUrl && !token) return {problem: 'Не заданы ни адрес сайта, ни ключ: Claude запустил мост без них. ' + REDO + ' Адрес и ключ нужно передавать флагами --env, одной команды export недостаточно.'};
  if (!rawUrl) return {problem: 'Не задан адрес сайта (DIAFILM_URL). ' + REDO};
  if (!token) return {problem: 'Не задан ключ (DIAFILM_TOKEN). ' + REDO};
  if (/^(your[_-]|replace[_-]with)/i.test(token)) return {problem: 'В настройках вместо ключа осталась заготовка из примера. Замените её на настоящий ключ: его выдаёт владелец сайта на странице /admin.'};
  if (!/^https?:\/\//i.test(rawUrl)) return {problem: `Адрес сайта «${rawUrl}» нужно писать с самого начала: https://адрес-сайта. ${REDO}`};

  let url;
  try { url = new URL(rawUrl); } catch { return {problem: `Адрес сайта «${rawUrl}» написан с ошибкой. Он должен выглядеть так: https://адрес-сайта. ${REDO}`}; }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) return {problem: `Адрес «${rawUrl}» начинается с http://. Для настоящего сайта нужен https://, иначе ключ могут перехватить. Простой http:// допустим только для localhost (проверка у себя на компьютере). ${REDO}`};

  // Берём только «сайт» без пути: так не мешает ни /admin, ни /claude-mcp на конце,
  // которые легко скопировать из панели автора вместе с адресом.
  return {endpoint: url.origin + '/claude-mcp', host: url.host, token};
}

const setup = readSetup();
if (setup.problem) console.error('[diafilm] ' + setup.problem);

// ---------- Понятные тексты ошибок ----------

function explainNetwork(e) {
  const code = e?.cause?.code || e?.code || '';
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError' || ['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(code))
    return `Сайт ${setup.host} не ответил за ${Math.round(TIMEOUT_MS / 1000)} секунд. Проверьте интернет и повторите.`;
  if (['ENOTFOUND', 'EAI_AGAIN'].includes(code))
    return `Не нашёл сайт ${setup.host}. Проверьте, что адрес написан без ошибок и что компьютер подключён к интернету.`;
  if (code === 'ECONNREFUSED')
    return `Сайт ${setup.host} не принимает соединение. Если вы проверяете сказки у себя на компьютере, запустите «npm run dev» и не закрывайте его окно. Иначе проверьте адрес.`;
  if (['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'].includes(code))
    return 'Соединение с сайтом оборвалось. Повторите попытку.';
  if (/CERT|SSL|TLS/i.test(code))
    return `Не удалось проверить защищённое соединение с ${setup.host} (${code}). Проверьте адрес и правильность даты на компьютере.`;
  return `Не удалось связаться с сайтом ${setup.host}: ${e?.cause?.message || e?.message || 'причина неизвестна'}.`;
}

function explainHttp(status) {
  if (status === 401) return `Сайт не принял ключ (ошибка 401). Ключ неверный, или владелец создал новый, а старый перестал работать. Попросите у владельца актуальный ключ. ${REDO}`;
  if (status === 404 || status === 405) return `По адресу ${setup.host} нет сервера «Диафильм» (ошибка ${status}). Проверьте адрес сайта.`;
  if (status === 413) return 'Запрос слишком большой для сайта (ошибка 413). Уменьшите картинку и повторите.';
  if (status === 429) return 'Сайт просит не торопиться (ошибка 429). Подождите минуту и повторите.';
  if (status >= 500) return `Сайт ${setup.host} сейчас не справляется (ошибка ${status}). Подождите немного и повторите.`;
  return `Сайт ответил неожиданной ошибкой ${status}. Проверьте адрес и ключ.`;
}

function explainFile(e, path) {
  if (e?.code === 'ENOENT' || e?.code === 'ENOTDIR') return `Файл не найден: ${path}. Проверьте путь и имя файла.`;
  if (e?.code === 'EACCES' || e?.code === 'EPERM') return `Нет доступа к файлу ${path}. Разрешите программе доступ к этой папке (на Mac: Настройки → Конфиденциальность и безопасность → Файлы и папки) или перенесите картинку в другую папку.`;
  return `Не удалось прочитать файл ${path}: ${e?.message || 'причина неизвестна'}.`;
}

// ---------- Связь с сайтом ----------

async function remote(msg) {
  let r;
  try {
    r = await fetch(setup.endpoint, {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + setup.token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream'},
      body: JSON.stringify(msg),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (e) { throw new UserError(explainNetwork(e)); }
  if (r.status === 202 || r.status === 204) return null;
  if (!r.ok) throw new UserError(explainHttp(r.status));
  try { return await r.json(); }
  catch { throw new UserError(`Сайт ${setup.host} ответил не так, как отвечает «Диафильм». Скорее всего, адрес указан неверно.`); }
}

// ---------- Свой инструмент: картинка с диска ----------

const localTool = {
  name: 'upload_image_file',
  description: 'Прочитать картинку PNG, JPEG или WebP с компьютера пользователя и прикрепить к главе. Нужен полный путь к файлу. Используйте только файлы, которые разрешил пользователь. Не больше 6 МБ.',
  inputSchema: {type: 'object', properties: {id: {type: 'string', description: 'ID сказки'}, frame: {type: 'integer', minimum: 1, description: 'Номер главы, начиная с 1'}, path: {type: 'string', description: 'Полный путь к картинке, например /Users/имя/Pictures/1.png'}}, required: ['id', 'frame', 'path'], additionalProperties: false}
};

async function prepareUpload(msg) {
  const a = msg.params.arguments || {};
  if (typeof a.id !== 'string' || !a.id || !Number.isInteger(a.frame) || a.frame < 1 || typeof a.path !== 'string' || !a.path.trim())
    throw new UserError('Нужны три значения: id сказки, номер главы (frame, начиная с 1) и путь к картинке (path).');
  const path = resolve(a.path.trim().replace(/^~(?=$|[\\/])/, () => homedir()));
  let info;
  try { info = await stat(path); } catch (e) { throw new UserError(explainFile(e, path)); }
  if (info.isDirectory()) throw new UserError(`«${path}» — это папка, а не картинка. Укажите путь к самому файлу.`);
  if (!info.isFile()) throw new UserError(`«${path}» не похоже на обычный файл. Укажите путь к картинке.`);
  const ext = extname(path).toLowerCase();
  if (!IMAGE_TYPES.includes(ext)) throw new UserError(`Нужна картинка PNG, JPEG или WebP, а у файла «${path}» расширение «${ext || 'нет'}».`);
  if (info.size === 0) throw new UserError(`Файл ${path} пустой.`);
  if (info.size > MAX_IMAGE) throw new UserError(`Файл весит ${(info.size / 1048576).toFixed(1)} МБ, а можно не больше 6 МБ. Уменьшите картинку и повторите.`);
  let bytes;
  try { bytes = await readFile(path); } catch (e) { throw new UserError(explainFile(e, path)); }
  return {...msg, params: {name: 'upload_image', arguments: {id: a.id, frame: a.frame, base64: bytes.toString('base64')}}};
}

// ---------- Обработка одного сообщения ----------

async function handle(msg) {
  const id = msg?.id;
  try {
    if (setup.problem) {
      // Остаёмся на связи и честно говорим, что не так: на первом же шаге (initialize)
      // Claude покажет этот текст человеку.
      if (id === undefined) return null;
      if (msg.method === 'ping') return {jsonrpc: '2.0', id, result: {}};
      return {jsonrpc: '2.0', id, error: {code: -32000, message: setup.problem}};
    }
    const upload = msg.method === 'tools/call' && msg.params?.name === 'upload_image_file';
    const reply = await remote(upload ? await prepareUpload(msg) : msg);
    if (msg.method === 'tools/list' && Array.isArray(reply?.result?.tools) && !reply.result.tools.some(t => t.name === localTool.name)) reply.result.tools.push(localTool);
    return reply;
  } catch (e) {
    let text = e.message;
    if (!(e instanceof UserError)) { console.error('[diafilm]', e); text = 'Неожиданная ошибка моста: ' + (e?.message || e); }
    if (id === undefined) { console.error('[diafilm] ' + text); return null; }
    // Сбой при вызове инструмента отдаём как результат инструмента: так Claude прочитает текст и перескажет его.
    if (msg.method === 'tools/call') return {jsonrpc: '2.0', id, result: {isError: true, content: [{type: 'text', text}]}};
    return {jsonrpc: '2.0', id, error: {code: -32000, message: text}};
  }
}

const lines = readline.createInterface({input: process.stdin, crlfDelay: Infinity});
for await (const line of lines) {
  if (!line.trim()) continue;
  let msg;
  try { msg = JSON.parse(line); } catch { console.error('[diafilm] Получена строка не в формате JSON, пропускаю.'); continue; }
  const reply = await handle(msg);
  if (reply && msg?.id !== undefined) process.stdout.write(JSON.stringify(reply) + '\n');
}
