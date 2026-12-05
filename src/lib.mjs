import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = process.env.PROJETO_RAIZ || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const config = JSON.parse(fs.readFileSync(path.join(RAIZ, 'config.json'), 'utf8'));
const dirPosts = path.join(RAIZ, 'posts');

export const TIPOS = ['imagem', 'carrossel', 'reel'];

export function lerPosts() {
  if (!fs.existsSync(dirPosts)) return [];
  return fs.readdirSync(dirPosts, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(dirPosts, d.name, 'post.json')))
    .map(d => {
      const pasta = path.join(dirPosts, d.name);
      return { id: d.name, pasta, dados: JSON.parse(fs.readFileSync(path.join(pasta, 'post.json'), 'utf8')) };
    })
    .sort((a, b) => Date.parse(a.dados.data) - Date.parse(b.dados.data));
}

export function salvar(post) {
  fs.writeFileSync(path.join(post.pasta, 'post.json'), JSON.stringify(post.dados, null, 2) + '\n');
}

export function midias(post) {
  const ext = post.dados.tipo === 'reel' ? /\.mp4$/i : /\.jpe?g$/i;
  return fs.readdirSync(post.pasta).filter(f => ext.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

// Promessas que podem enganar o leitor ou derrubar o alcance da conta.
const PROIBIDO = [
  /milagros/i, /garantizad/i, /sin esfuerzo/i, /quema(r)? grasa r[aá]pid/i, /antes y despu[eé]s/i,
  /(baja|pierde|adelgaza)\w*\s+(hasta\s+)?\d+\s*(kg|kilos|libras)/i, /\bcura\b/i, /detox/i,
];

export function problemas(post) {
  const d = post.dados, p = [];
  if (!TIPOS.includes(d.tipo)) p.push(`tipo deve ser: ${TIPOS.join(', ')}`);
  if (!/(Z|[+-]\d\d:\d\d)$/.test(d.data || '') || Number.isNaN(Date.parse(d.data))) p.push('data precisa de fuso, ex: 2026-12-07T19:30:00-06:00');
  if (!d.legenda?.trim()) p.push('falta a legenda');
  if ((d.legenda || '').length > 2200) p.push('legenda passa de 2200 letras');
  if (((d.legenda || '').match(/#[\p{L}\p{N}_]+/gu) || []).length > 5) p.push('use no máximo 5 hashtags');
  const texto = JSON.stringify([d.legenda, d.telas]);
  for (const r of PROIBIDO) { const m = texto.match(r); if (m) p.push(`promessa proibida: "${m[0]}"`); }
  if (d.repost) {
    if (!d.repost.autor || !d.repost.autorizacao) p.push('repost precisa de autor e autorizacao');
    else if (!(d.legenda || '').includes(d.repost.autor)) p.push(`a legenda precisa citar ${d.repost.autor}`);
  }
  if (TIPOS.includes(d.tipo)) {
    const n = midias(post).length;
    if (d.tipo === 'carrossel' ? n < 2 || n > 10 : n !== 1) p.push(`quantidade de arquivos errada para ${d.tipo}: ${n}`);
  }
  return p;
}
