// Transforma as "telas" de cada rascunho em JPG (imagem/carrossel) ou MP4 (reel).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { config, lerPosts } from './lib.mjs';

const navegador = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(f => fs.existsSync(f));
if (!navegador) throw new Error('Edge ou Chrome não encontrado');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'igfit-'));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ffmpeg = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);

function html(t, i, total, h) {
  const c = config.cores, capa = i === 0;
  const foto = t.foto ? pathToFileURL(t.foto).href : '';
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}html,body{overflow:hidden}
body{width:1080px;height:${h}px;background:${capa ? c.texto : c.fundo};color:${capa ? c.fundo : c.texto};font-family:"Segoe UI",Arial,sans-serif}
.p{position:relative;width:1080px;height:${h}px;padding:${h > 1400 ? '230px 100px 330px' : '100px 90px 150px'};display:flex;flex-direction:column;justify-content:center;gap:38px}
.p.f{background:linear-gradient(#0009,#0009),url("${foto}") center/cover;color:#fff}
.e{align-self:flex-start;background:${c.destaque};color:#fff;padding:12px 28px;border-radius:99px;font-size:32px;font-weight:700}
h1{font-size:${capa ? 96 : 70}px;line-height:1.08;font-weight:800}
p{font-size:44px;line-height:1.4}
li{list-style:none;font-size:43px;line-height:1.3;padding:20px 0 20px 34px;border-left:10px solid ${c.destaque};margin-bottom:18px}
.r{position:absolute;left:90px;right:90px;bottom:${h > 1400 ? 250 : 60}px;display:flex;justify-content:space-between;font-size:32px;opacity:.8}
</style><div class="p ${foto ? 'f' : ''}">${t.etiqueta ? `<div class="e">${esc(t.etiqueta)}</div>` : ''}<h1>${esc(t.titulo)}</h1>
${t.texto ? `<p>${esc(t.texto)}</p>` : ''}${t.lista ? `<ul style="padding:0">${t.lista.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
<div class="r"><span>${esc(config.perfil)}</span><span>${total > 1 && h < 1400 ? `${i + 1}/${total}` : ''}</span></div></div>`;
}

function tela(t, i, total, h, saida, n) {
  const pag = path.join(tmp, `${n}.html`), png = path.join(tmp, `${n}.png`);
  fs.writeFileSync(pag, html(t, i, total, h));
  // Janela mais alta e corte depois: o modo headless perde alguns pixels na altura.
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--allow-file-access-from-files', `--user-data-dir=${path.join(tmp, 'perfil')}`, `--window-size=1080,${h + 250}`,
    `--screenshot=${png}`, pathToFileURL(pag).href], { stdio: 'ignore', timeout: 60000 });
  if (!fs.existsSync(png)) throw new Error(`o navegador não gerou a tela ${n}`);
  ffmpeg('-i', png, '-vf', `crop=1080:${h}:0:0`, '-q:v', '2', '-frames:v', '1', saida);
}

const alvo = process.argv[2];
let n = 0;
try {
  for (const post of lerPosts()) {
    const d = post.dados;
    if (d.estado !== 'rascunho' || d.repost || !d.telas || (alvo && post.id !== alvo)) continue;
    const telas = d.telas.map(t => t.foto ? { ...t, foto: path.resolve(post.pasta, t.foto) } : t);
    if (d.tipo === 'imagem') telas.splice(1);
    // Apaga só arquivos gerados por este script, para não sobrar tela antiga.
    for (const f of fs.readdirSync(post.pasta)) if (/^(tela-\d+\.jpg|reel\.mp4)$/.test(f)) fs.unlinkSync(path.join(post.pasta, f));
    const reel = d.tipo === 'reel', h = reel ? 1920 : 1350, arq = [];
    telas.forEach((t, i) => {
      const s = path.join(reel ? tmp : post.pasta, reel ? `${post.id}-${i}.jpg` : `tela-${i + 1}.jpg`);
      tela(t, i, telas.length, h, s, n++); arq.push(s);
    });
    if (reel) {
      const s = config.segundosPorTela;
      const ent = arq.flatMap(a => ['-loop', '1', '-t', String(s), '-r', '30', '-i', a]);
      ffmpeg(...ent, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-filter_complex',
        arq.map((_, i) => `[${i}:v]`).join('') + `concat=n=${arq.length}:v=1:a=0,format=yuv420p[v]`,
        '-map', '[v]', '-map', `${arq.length}:a`, '-c:v', 'libx264', '-c:a', 'aac', '-t', String(s * arq.length),
        '-movflags', '+faststart', path.join(post.pasta, 'reel.mp4'));
    }
    console.log('criado:', post.id);
  }
} finally { try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {} }
