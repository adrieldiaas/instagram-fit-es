import { config } from './lib.mjs';
const BASE = `${process.env.IG_API_BASE || 'https://graph.facebook.com'}/${config.versaoApi}`;

export const { IG_TOKEN, IG_USER_ID } = process.env;
export function exigirChaves() {
  if (!IG_TOKEN || !IG_USER_ID) throw new Error('Faltam IG_TOKEN e IG_USER_ID (veja o COMECE-AQUI.md)');
}

export async function api(metodo, rota, dados = {}) {
  const q = new URLSearchParams(dados);
  const url = `${BASE}/${rota}` + (metodo === 'GET' ? `?${q}` : '');
  const r = await fetch(url, {
    method: metodo, body: metodo === 'GET' ? undefined : q,
    headers: { Authorization: `Bearer ${IG_TOKEN}` }, signal: AbortSignal.timeout(60000),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`Instagram: ${j.error?.message || r.status} (código ${j.error?.code ?? '?'})`);
  return j;
}
