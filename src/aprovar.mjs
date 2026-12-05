// npm run aprovar -- ID [ID...]
import { lerPosts, problemas, salvar } from './lib.mjs';
const ids = process.argv.slice(2);
if (!ids.length) { console.error('Informe o nome da pasta do post.'); process.exit(1); }
const posts = lerPosts();
for (const id of ids) {
  const p = posts.find(x => x.id === id);
  const erros = !p ? ['post não existe'] : problemas(p);
  if (p && p.dados.estado !== 'rascunho') erros.push(`estado atual é ${p.dados.estado}`);
  if (p && Date.parse(p.dados.data) < Date.now()) erros.push('a data já passou');
  if (erros.length) { console.error(`${id}: ${erros.join('; ')}`); process.exitCode = 1; continue; }
  p.dados.estado = 'aprovado'; salvar(p); console.log('aprovado:', id);
}
