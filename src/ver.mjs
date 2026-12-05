import { lerPosts, problemas } from './lib.mjs';
for (const p of lerPosts()) {
  console.log(`${p.dados.data}  [${p.dados.estado}]  ${p.dados.tipo}  ${p.id}`);
  if (p.dados.estado !== 'publicado') for (const x of problemas(p)) console.log('   ! ' + x);
  if (p.dados.erro) console.log('   ! ' + p.dados.erro);
}
