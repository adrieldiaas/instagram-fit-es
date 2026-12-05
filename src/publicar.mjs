// Publica no máximo um post aprovado por execução.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { RAIZ, lerPosts, midias, problemas, salvar } from './lib.mjs';
import { api, exigirChaves, IG_USER_ID } from './api.mjs';

const ESPERA = Number(process.env.ESPERA_MS || 15000);
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8' }).trim();
const naNuvem = process.env.GITHUB_ACTIONS === 'true';

// O commit fixo no endereço garante que o arquivo é exatamente o aprovado.
const sha = naNuvem ? git('rev-parse', 'HEAD') : 'local';
const url = (post, f) => (process.env.MIDIA_BASE || `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/${sha}`)
  + `/posts/${encodeURIComponent(post.id)}/${encodeURIComponent(f)}`;

function gravar(post, msg) {
  salvar(post);
  if (!naNuvem) return;
  git('add', path.join(post.pasta, 'post.json'));
  git('commit', '-m', msg);
  git('pull', '--rebase');
  git('push');
}

async function pronto(id) {
  for (let i = 0; i < 40; i++) {
    const { status_code } = await api('GET', id, { fields: 'status_code' });
    if (status_code === 'FINISHED') return;
    if (status_code !== 'IN_PROGRESS') throw new Error(`mídia recusada: ${status_code}`);
    await new Promise(r => setTimeout(r, ESPERA));
  }
  throw new Error('o Instagram demorou demais para processar');
}

async function preparar(post) {
  const { tipo, legenda } = post.dados, arq = midias(post), rota = `${IG_USER_ID}/media`;
  const novo = async d => { const { id } = await api('POST', rota, d); await pronto(id); return id; };
  if (tipo === 'imagem') return novo({ image_url: url(post, arq[0]), caption: legenda });
  if (tipo === 'reel') return novo({ media_type: 'REELS', video_url: url(post, arq[0]), caption: legenda, share_to_feed: 'true' });
  const filhos = [];
  for (const f of arq) filhos.push(await novo({ image_url: url(post, f), is_carousel_item: 'true' }));
  return novo({ media_type: 'CAROUSEL', children: filhos.join(','), caption: legenda });
}

async function main() {
  const agora = Date.now(), todos = lerPosts();
  const preso = todos.find(p => p.dados.estado === 'publicando');
  if (preso) throw new Error(`${preso.id} parou no meio. Veja no Instagram se ele saiu e corrija o estado.`);
  const post = todos.find(p => p.dados.estado === 'aprovado' && Date.parse(p.dados.data) <= agora);
  if (!post) return console.log('Nada para publicar agora.');
  exigirChaves();
  const d = post.dados;
  const falhar = (msg) => { d.estado = 'erro'; d.erro = msg; gravar(post, `erro: ${post.id}`); throw new Error(`${post.id}: ${msg}`); };
  const p = problemas(post);
  if (p.length) falhar(p.join('; '));
  if (agora - Date.parse(d.data) > 12 * 3600e3) falhar('atrasou mais de 12 horas; escolha outra data');
  let container;
  try { container = await preparar(post); } catch (e) { falhar(e.message); }
  // Grava antes de publicar: se algo cair aqui, o post NÃO sai duas vezes.
  d.estado = 'publicando'; gravar(post, `publicando: ${post.id}`);
  const { id } = await api('POST', `${IG_USER_ID}/media_publish`, { creation_id: container });
  d.estado = 'publicado'; d.instagramId = id; d.publicadoEm = new Date().toISOString(); delete d.erro;
  gravar(post, `publicado: ${post.id}`);
  console.log('publicado:', post.id);
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
