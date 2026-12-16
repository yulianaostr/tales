import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp, mkdir, writeFile, copyFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// Сборка не нужна: маршрут /claude-mcp не использует встроенные статические файлы.
// (server.test.mjs пересобирает dist, а тесты идут параллельно, поэтому здесь dist не трогаем.)
import worker from '../worker/index.js';

const BRIDGE = new URL('../mcp/stdio.mjs', import.meta.url).pathname;
const TOKEN = 'bridge-test-key';
const IMAGE = new URL('../public/assets/star-1.webp', import.meta.url).pathname;

class Bucket {
  m = new Map();
  async put(k, v, o = {}) { this.m.set(k, {v, o}); }
  async get(k) { const x = this.m.get(k); return x ? {body: x.v, text: async () => typeof x.v === 'string' ? x.v : new TextDecoder().decode(x.v), httpMetadata: x.o.httpMetadata, customMetadata: x.o.customMetadata} : null; }
  async delete(k) { this.m.delete(k); }
  async list({prefix}) { return {objects: [...this.m].filter(([k]) => k.startsWith(prefix)).map(([key, {o}]) => ({key, customMetadata: o.customMetadata})), truncated: false}; }
}

const listen = server => new Promise(res => server.listen(0, '127.0.0.1', () => res(`http://127.0.0.1:${server.address().port}`)));
let real, base, workDir;
const servers = [];
async function stub(handler) { const s = http.createServer(handler); servers.push(s); return listen(s); }

before(async () => {
  const env = {BUCKET: new Bucket(), DIAFILM_ADMIN_TOKEN: TOKEN};
  real = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const r = await worker.fetch(new Request('http://localhost' + req.url, {method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks)}), env);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  servers.push(real);
  base = await listen(real);
  workDir = await mkdtemp(join(tmpdir(), 'diafilm-bridge-'));
});
after(async () => { servers.forEach(s => s.closeAllConnections?.() ?? 0); servers.forEach(s => s.close()); await rm(workDir, {recursive: true, force: true}); });

// Запускает мост как настоящий клиент: общение по строкам JSON через стандартный ввод и вывод.
function startBridge(config = {}, extra = {}) {
  const env = {...process.env, ...extra};
  delete env.DIAFILM_URL; delete env.DIAFILM_TOKEN;
  if (config.url !== undefined) env.DIAFILM_URL = config.url;
  if (config.token !== undefined) env.DIAFILM_TOKEN = config.token;
  const p = spawn(process.execPath, [BRIDGE], {env, stdio: ['pipe', 'pipe', 'pipe']});
  const waiting = new Map(); let buffer = '', n = 0;
  p.stdout.on('data', d => { buffer += d; let i; while ((i = buffer.indexOf('\n')) >= 0) { const m = JSON.parse(buffer.slice(0, i)); buffer = buffer.slice(i + 1); waiting.get(m.id)?.(m); } });
  const ask = (method, params = {}) => new Promise((res, rej) => { const id = ++n; const t = setTimeout(() => rej(new Error('мост не ответил на ' + method)), 20000); waiting.set(id, m => { clearTimeout(t); res(m); }); p.stdin.write(JSON.stringify({jsonrpc: '2.0', id, method, params}) + '\n'); });
  const call = async (name, args) => { const r = await ask('tools/call', {name, arguments: args}); assert.ok(r.result, 'ожидался результат, а не ошибка протокола: ' + JSON.stringify(r)); const text = r.result.content[0].text; return r.result.isError ? {error: text} : JSON.parse(text); };
  return {ask, call, write: s => p.stdin.write(s), alive: () => p.exitCode === null, close: () => p.kill()};
}
async function withBridge(config, extra, fn) { const b = startBridge(config, extra); try { return await fn(b); } finally { b.close(); } }
const initError = async (config, extra) => withBridge(config, extra, async b => { const r = await b.ask('initialize', {protocolVersion: '2025-06-18'}); assert.ok(r.error, 'ожидалась ошибка: ' + JSON.stringify(r)); return r.error.message; });

test('рабочий путь: 9 инструментов, сказка, картинка с диска, публикация', async () => {
  await withBridge({url: base, token: TOKEN}, {}, async b => {
    assert.equal((await b.ask('initialize', {protocolVersion: '2025-06-18'})).result.serverInfo.name, 'diafilm');
    const names = (await b.ask('tools/list')).result.tools.map(t => t.name);
    assert.equal(names.length, 9); assert.ok(names.includes('upload_image_file'));
    const s = await b.call('create_story', {title: 'Мост', age: '3–6', category: 'Дружба', frames: [{title: 'Раз', text: 'Текст'}]});
    const up = await b.call('upload_image_file', {id: s.id, frame: 1, path: IMAGE});
    assert.match(up.image, /^\/media\//);
    assert.equal((await b.call('publish_story', {id: s.id, confirm: true})).status, 'published');
  });
});

test('адрес принимается в любом виде, который легко скопировать из панели автора', async () => {
  for (const url of [base, base + '/', base + '/claude-mcp', base + '/admin', `"${base}/admin"`, '  ' + base + '  '])
    await withBridge({url, token: TOKEN}, {}, async b => assert.ok((await b.ask('initialize', {protocolVersion: '2025-06-18'})).result, 'адрес не принят: ' + url));
});

test('нет адреса или ключа: мост не падает, а объясняет, что делать', async () => {
  await withBridge({}, {}, async b => {
    const r = await b.ask('initialize', {protocolVersion: '2025-06-18'});
    assert.match(r.error.message, /Не заданы ни адрес сайта, ни ключ/); assert.match(r.error.message, /--env/); assert.match(r.error.message, /START\.md/);
    assert.ok(b.alive(), 'мост должен оставаться на связи');
    assert.deepEqual((await b.ask('ping')).result, {});
    assert.match((await b.ask('tools/list')).error.message, /Не заданы/);
  });
  assert.match(await initError({url: base}), /Не задан ключ/);
  assert.match(await initError({token: TOKEN}), /Не задан адрес сайта/);
  assert.match(await initError({url: '', token: ''}), /Не заданы ни адрес сайта, ни ключ/);
});

test('заготовка из примера вместо ключа узнаётся', async () => {
  for (const token of ['YOUR_TOKEN', 'YOUR_EDITOR_TOKEN', 'replace-with-the-editor-token'])
    assert.match(await initError({url: base, token}), /заготовка/);
});

test('плохой адрес: без https, с опечаткой, http для чужого сайта', async () => {
  assert.match(await initError({url: 'diafilm.example.site', token: TOKEN}), /с самого начала: https:\/\//);
  assert.match(await initError({url: 'https://', token: TOKEN}), /написан с ошибкой/);
  const m = await initError({url: 'http://example.com', token: TOKEN});
  assert.match(m, /нужен https:\/\//); assert.match(m, /localhost/);
});

test('ключ никогда не попадает в тексты ошибок', async () => {
  const secret = 'super-secret-key-0123456789';
  for (const url of [base, 'http://example.com', 'diafilm.example.site', 'http://127.0.0.1:1'])
    assert.ok(!(await initError({url, token: secret})).includes(secret));
});

test('неверный ключ: понятное объяснение, а не «HTTP 401»', async () => {
  const m = await initError({url: base, token: 'wrong-key'});
  assert.match(m, /не принял ключ/); assert.match(m, /владелец/); assert.match(m, /START\.md/);
});

test('сайт недоступен: порт закрыт, имя не найдено, сайт молчит', async () => {
  const closed = http.createServer(); const url = await listen(closed); await new Promise(r => closed.close(r));
  assert.match(await initError({url, token: TOKEN}), /не принимает соединение[\s\S]*npm run dev/);
  assert.match(await initError({url: 'https://diafilm-test.invalid', token: TOKEN}, {DIAFILM_TIMEOUT_MS: '8000'}), /Не нашёл сайт|не ответил|Не удалось связаться/);
  const silent = await stub(() => {});
  assert.match(await initError({url: silent, token: TOKEN}, {DIAFILM_TIMEOUT_MS: '300'}), /не ответил за \d+ секунд/);
});

test('сайт отвечает странно: не тот адрес, сбой на сайте, не «Диафильм»', async () => {
  assert.match(await initError({url: await stub((q, s) => { s.writeHead(404); s.end('no'); }), token: TOKEN}), /нет сервера «Диафильм» \(ошибка 404\)/);
  assert.match(await initError({url: await stub((q, s) => { s.writeHead(502); s.end('bad'); }), token: TOKEN}), /сейчас не справляется \(ошибка 502\)/);
  assert.match(await initError({url: await stub((q, s) => { s.writeHead(429); s.end('slow'); }), token: TOKEN}), /не торопиться \(ошибка 429\)/);
  assert.match(await initError({url: await stub((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end('<html>привет</html>'); }), token: TOKEN}), /не так, как отвечает «Диафильм»/);
});

test('сбой при вызове инструмента приходит как результат с текстом, который Claude перескажет', async () => {
  const closed = http.createServer(); const url = await listen(closed); await new Promise(r => closed.close(r));
  await withBridge({url, token: TOKEN}, {}, async b => assert.match((await b.call('get_story', {id: 'x'})).error, /не принимает соединение/));
});

test('картинка с диска: каждая проблема объяснена словами', async () => {
  const dir = join(workDir, 'pics'); await mkdir(dir);
  const big = join(dir, 'big.png'); await writeFile(big, Buffer.alloc(6 * 1024 * 1024 + 1));
  const empty = join(dir, 'empty.png'); await writeFile(empty, '');
  const text = join(dir, 'note.txt'); await writeFile(text, 'привет');
  await withBridge({url: base, token: TOKEN}, {}, async b => {
    const s = await b.call('create_story', {title: 'Ошибки', age: '3–6', category: 'Дружба', frames: [{title: 'Раз', text: 'Текст'}]});
    const up = path => b.call('upload_image_file', {id: s.id, frame: 1, path});
    assert.match((await up(join(dir, 'нет.png'))).error, /Файл не найден: .*нет\.png\. Проверьте путь/);
    assert.match((await up(dir)).error, /это папка, а не картинка/);
    assert.match((await up(text)).error, /PNG, JPEG или WebP[\s\S]*«\.txt»/);
    assert.match((await up(empty)).error, /пустой/);
    assert.match((await up(big)).error, /весит 6\.0 МБ, а можно не больше 6 МБ/);
    assert.match((await b.call('upload_image_file', {id: s.id, path: IMAGE})).error, /Нужны три значения/);
    assert.match((await b.call('upload_image_file', {id: s.id, frame: 0, path: IMAGE})).error, /Нужны три значения/);
    assert.match((await b.call('upload_image_file', {})).error, /Нужны три значения/);
    assert.equal((await b.call('get_story', {id: s.id})).frames[0].image, null, 'ни одна неудачная попытка не должна прикрепить картинку');
  });
});

test('~ в пути заменяется на домашнюю папку', async () => {
  const home = join(workDir, 'home'); await mkdir(home); await copyFile(IMAGE, join(home, 'pic.webp'));
  await withBridge({url: base, token: TOKEN}, {HOME: home, USERPROFILE: home}, async b => {
    const s = await b.call('create_story', {title: 'Дом', age: '3–6', category: 'Дружба', frames: [{title: 'Раз', text: 'Текст'}]});
    assert.match((await b.call('upload_image_file', {id: s.id, frame: 1, path: '~/pic.webp'})).image, /^\/media\//);
  });
});

test('мусор на входе не роняет мост', async () => {
  await withBridge({url: base, token: TOKEN}, {}, async b => {
    b.write('это не JSON\n\n   \n{"сломанный":\n');
    b.write(JSON.stringify({jsonrpc: '2.0', method: 'notifications/initialized'}) + '\n');
    assert.ok((await b.ask('ping')).result, 'после мусора мост должен отвечать');
    assert.ok(b.alive());
  });
});
