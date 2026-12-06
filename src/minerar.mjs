// Lê números públicos de perfis do nicho pela API oficial (Business Discovery).
// Não baixa foto nem vídeo de ninguém. Descobre perfis novos pelas @menções
// das legendas e ranqueia as hashtags dos posts que mais engajam.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, config } from './lib.mjs';
import { api, exigirChaves, IG_USER_ID } from './api.mjs';

exigirChaves();
const dir = path.join(RAIZ, 'mineracao');
const arqDesc = path.join(dir, 'descobertos.json');
fs.mkdirSync(dir, { recursive: true });
// descobertos: { nome: { citado: n, avaliado: data|null, engajamento: %|null, motivo } }
const desc = fs.existsSync(arqDesc) ? JSON.parse(fs.readFileSync(arqDesc, 'utf8')) : {};
const limpar = s => s.replace(/^@/, '').toLowerCase();
const fixos = [...config.perfisParaMinerar, ...(config.perfisExtras || [])].map(limpar);
const bons = Object.entries(desc).filter(([, v]) => v.engajamento >= 1).map(([k]) => k);
const novos = Object.entries(desc).filter(([, v]) => !v.avaliado).sort((a, b) => b[1].citado - a[1].citado)
  .slice(0, config.novosPerfisPorSemana ?? 10).map(([k]) => k);
const fila = [...new Set([...fixos, ...bons, ...novos])];

const achados = [], perfis = [], falhas = [];
const pontos = m => (m.like_count || 0) + 3 * (m.comments_count || 0);
for (const nome of fila) {
  if (!/^[\w.]{1,30}$/.test(nome)) { falhas.push(`${nome}: nome inválido`); continue; }
  try {
    const { business_discovery: b } = await api('GET', IG_USER_ID, { fields:
      `business_discovery.username(${nome}){followers_count,media.limit(30){caption,like_count,comments_count,view_count,media_product_type,permalink,timestamp}}` });
    const posts = b.media?.data || [];
    const media = posts.reduce((s, m) => s + pontos(m), 0) / (posts.length || 1);
    const engajamento = b.followers_count ? +(100 * media / b.followers_count).toFixed(2) : 0;
    perfis.push({ perfil: nome, seguidores: b.followers_count, engajamento, posts: posts.length });
    if (desc[nome]) Object.assign(desc[nome], { avaliado: new Date().toISOString(), engajamento, motivo: null });
    for (const m of posts) {
      achados.push({ perfil: nome, seguidores: b.followers_count,
        vezesAcimaDaMedia: +(pontos(m) / (media || 1)).toFixed(2), curtidas: m.like_count ?? null,
        comentarios: m.comments_count ?? null, visualizacoes: m.view_count ?? null, formato: m.media_product_type, data: m.timestamp, link: m.permalink, legenda: m.caption });
      for (const [, men] of (m.caption || '').matchAll(/@([\w.]{1,30})/g)) {
        const k = men.replace(/\.$/, '').toLowerCase();
        if (k === nome || k === limpar(config.perfil) || fixos.includes(k)) continue;
        desc[k] ??= { citado: 0, avaliado: null, engajamento: null };
        desc[k].citado++;
      }
    }
  } catch (e) {
    falhas.push(`${nome}: ${e.message}`);
    // Conta pessoal ou inexistente: não tenta de novo toda semana.
    if (desc[nome]) Object.assign(desc[nome], { avaliado: new Date().toISOString(), engajamento: 0, motivo: e.message });
  }
}

achados.sort((a, b) => b.vezesAcimaDaMedia - a.vezesAcimaDaMedia);
// Hashtags pesadas pelo desempenho de cada post.
const tags = {};
for (const a of achados) for (const [, t] of (a.legenda || '').matchAll(/#([\p{L}\p{N}_]+)/gu)) {
  const k = t.toLowerCase(); tags[k] ??= { hashtag: '#' + k, usos: 0, forca: 0 };
  tags[k].usos++; tags[k].forca += a.vezesAcimaDaMedia;
}
const hashtags = Object.values(tags).filter(t => t.usos >= 2)
  .map(t => ({ ...t, forca: +(t.forca / t.usos).toFixed(2) }))
  .sort((a, b) => b.forca - a.forca || b.usos - a.usos).slice(0, 40);
perfis.sort((a, b) => b.engajamento - a.engajamento);

fs.writeFileSync(arqDesc, JSON.stringify(desc, null, 2) + '\n');
fs.writeFileSync(path.join(dir, 'resultado.json'), JSON.stringify({
  geradoEm: new Date().toISOString(), perfis, hashtags, falhas, achados: achados.slice(0, 80), todos: achados.map(({ legenda, ...a }) => ({ ...a, legenda: (legenda || '').slice(0, 300) })),
}, null, 2) + '\n');
console.log(`${perfis.length} perfis lidos, ${achados.length} posts, ${hashtags.length} hashtags; ${falhas.length} falhas`);
falhas.forEach(f => console.error('! ' + f));
if (!perfis.length) process.exitCode = 1;
