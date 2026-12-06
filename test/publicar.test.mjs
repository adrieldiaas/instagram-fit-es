// Usa um Instagram falso; nada vai para a internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const src = path.resolve(import.meta.dirname, '../src');

async function rodar(script, { posts = {}, config = {}, falharEm, copiar } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'igtest-'));
  if (copiar) fs.cpSync(path.join(copiar, 'mineracao'), path.join(raiz, 'mineracao'), { recursive: true });
  const base = JSON.parse(fs.readFileSync(path.resolve(src, '../config.json')));
  fs.writeFileSync(path.join(raiz, 'config.json'), JSON.stringify({ ...base, perfisExtras: [], ...config }));
  for (const [id, { arquivos, ...d }] of Object.entries(posts)) {
    const p = path.join(raiz, 'posts', id); fs.mkdirSync(p, { recursive: true });
    fs.writeFileSync(path.join(p, 'post.json'), JSON.stringify(d));
    for (const a of arquivos) fs.writeFileSync(path.join(p, a), 'x');
  }
  const chamadas = []; let n = 0;
  const s = http.createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c;
    chamadas.push({ url: q.url, dados: Object.fromEntries(new URLSearchParams(b)) });
    r.setHeader('content-type', 'application/json');
    if (falharEm && q.url.includes(falharEm)) { r.statusCode = 400; return r.end('{"error":{"message":"falha falsa","code":1}}'); }
    if (q.url.includes('business_discovery')) return r.end(JSON.stringify({ business_discovery: { followers_count: 9, media: { data: [
      { like_count: 10, comments_count: 0, caption: 'ok #avena' },
      { like_count: 90, comments_count: 0, permalink: 'top', caption: 'Receta de @nueva.cuenta #avena #fit' }] } } }));
    r.end(q.method === 'GET' ? '{"status_code":"FINISHED"}' : `{"id":"c${++n}"}`);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  const env = { ...process.env, PROJETO_RAIZ: raiz, IG_API_BASE: `http://127.0.0.1:${s.address().port}`, MIDIA_BASE: 'https://exemplo.test',
    IG_TOKEN: 't', IG_USER_ID: '1', GITHUB_ACTIONS: '' };
  const f = spawn(process.execPath, [path.join(src, script)], { env });
  let saida = ''; f.stdout.on('data', x => saida += x); f.stderr.on('data', x => saida += x);
  const codigo = await new Promise(ok => f.on('close', ok));
  s.close();
  const ler = id => JSON.parse(fs.readFileSync(path.join(raiz, 'posts', id, 'post.json')));
  return { codigo, saida, chamadas, ler, raiz };
}
const atras = h => new Date(Date.now() - h * 3600e3).toISOString();
const post = (x = {}) => ({ tipo: 'imagem', estado: 'aprovado', data: atras(0.1), legenda: 'Hola', arquivos: ['a.jpg'], ...x });

for (const [tipo, arquivos, criacoes] of [['imagem', ['a.jpg'], 1], ['reel', ['a.mp4'], 1], ['carrossel', ['tela-1.jpg', 'tela-2.jpg', 'tela-10.jpg'], 4]])
  test(`publica ${tipo}`, async () => {
    const r = await rodar('publicar.mjs', { posts: { p: post({ tipo, arquivos }) } });
    assert.equal(r.codigo, 0, r.saida);
    assert.equal(r.ler('p').estado, 'publicado');
    assert.equal(r.chamadas.filter(c => c.url.endsWith('/media')).length, criacoes);
    assert.equal(r.chamadas.filter(c => c.url.endsWith('/media_publish')).length, 1);
    if (tipo === 'carrossel') {
      assert.match(r.chamadas.filter(c => c.url.endsWith('/media'))[2].dados.image_url, /tela-10/);
      assert.equal(r.chamadas.find(c => c.dados.children).dados.children, 'c1,c2,c3');
    }
  });
test('não publica rascunho nem post do futuro', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post({ estado: 'rascunho' }), b: post({ data: atras(-2) }) } });
  assert.equal(r.codigo, 0); assert.equal(r.chamadas.length, 0);
});
test('só um por vez', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post(), b: post() } });
  assert.equal(r.chamadas.filter(c => c.url.endsWith('/media_publish')).length, 1);
});
test('repost sem autorização é barrado', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post({ repost: { autor: '@x' } }) } });
  assert.equal(r.ler('a').estado, 'erro'); assert.equal(r.chamadas.length, 0);
});
test('promessa enganosa é barrada', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post({ legenda: 'Pierde 10 kilos' }) } });
  assert.equal(r.ler('a').estado, 'erro'); assert.equal(r.chamadas.length, 0);
});
test('muito atrasado não sai', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post({ data: atras(13) }) } });
  assert.equal(r.ler('a').estado, 'erro'); assert.equal(r.chamadas.length, 0);
});
test('falha na mídia vira erro', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post() }, falharEm: '/1/media' });
  assert.equal(r.codigo, 1); assert.match(r.ler('a').erro, /falha falsa/);
});
test('dúvida ao publicar não repete o post', async () => {
  const r = await rodar('publicar.mjs', { posts: { a: post() }, falharEm: 'media_publish' });
  assert.equal(r.codigo, 1); assert.equal(r.ler('a').estado, 'publicando');
  const r2 = await rodar('publicar.mjs', { posts: { a: post({ estado: 'publicando' }) } });
  assert.equal(r2.codigo, 1); assert.equal(r2.chamadas.length, 0);
});
test('mineração ordena os melhores', async () => {
  const r = await rodar('minerar.mjs', { config: { perfisParaMinerar: ['@algum'] } });
  assert.equal(r.codigo, 0, r.saida);
  const res = JSON.parse(fs.readFileSync(path.join(r.raiz, 'mineracao/resultado.json')));
  assert.equal(res.achados[0].link, 'top');
  assert.equal(res.hashtags[0].hashtag, '#avena');
  assert.equal(res.perfis[0].engajamento, 555.56);
  const desc = JSON.parse(fs.readFileSync(path.join(r.raiz, 'mineracao/descobertos.json')));
  assert.equal(desc['nueva.cuenta'].citado, 1);
});
test('mineração avalia o perfil descoberto na semana seguinte', async () => {
  const r = await rodar('minerar.mjs', { config: { perfisParaMinerar: ['@algum'] } });
  const r2 = await rodar('minerar.mjs', { config: { perfisParaMinerar: [] }, copiar: r.raiz });
  assert.ok(r2.chamadas.some(c => c.url.includes('nueva.cuenta')), r2.saida);
});
