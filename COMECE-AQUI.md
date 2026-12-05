# Comece aqui

Faça uma vez só. Nunca mande o token no chat nem salve em arquivo.

## 1. Criar o app na Meta
1. Entre em developers.facebook.com com o Facebook que administra sua Página.
2. Crie um app do tipo **Empresa (Business)** e adicione o **Instagram com login do Facebook**.
3. Use o app só na sua própria conta. Pela documentação, isso não deve precisar de análise da Meta.

## 2. Pegar o token e o número da conta
1. Abra **Ferramentas > Explorador da Graph API** e escolha seu app.
2. Marque: `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `pages_show_list`, `pages_read_engagement`. Se a Página estiver em um portfólio empresarial, marque também `business_management`, `ads_management` e `ads_read`.
3. Gere o token e autorize sua Página e seu Instagram.
4. No **Depurador de token de acesso**, clique em **Estender token**. Copie o novo token.
5. Volte ao Explorador, cole o novo token e consulte:
   `me/accounts?fields=name,access_token,instagram_business_account`
6. Na sua Página, guarde dois valores:
   - `access_token` será o **IG_TOKEN**.
   - o `id` dentro de `instagram_business_account` será o **IG_USER_ID**.
7. Cole o IG_TOKEN no Depurador e veja a data de validade. Se tiver data, anote: antes dela, repita este passo.

## 3. Criar o repositório no GitHub
1. Crie uma conta grátis em github.com e um repositório **público** chamado `instagram-fit-es`.
   Precisa ser público porque o Instagram baixa as imagens por um link aberto. Os rascunhos enviados também ficam visíveis.
2. Peça ao Claude para enviar esta pasta ao repositório.
3. Em **Settings > Secrets and variables > Actions**, crie `IG_TOKEN` e `IG_USER_ID`.
4. Em **Settings > Actions > General > Workflow permissions**, escolha **Read and write**.

## 4. Primeiro teste
1. Coloque perfis do nicho em `perfisParaMinerar`, no `config.json`. Só funciona com contas profissionais.
2. Na aba **Actions**, rode **minerar**. Se terminar verde, o token funciona para minerar.
3. Aprove um post marcado para daqui a pouco, envie e acompanhe **publicar** na aba Actions.

## No dia a dia
Abra esta pasta no Claude Code e peça, por exemplo: "crie os posts da próxima semana".

O GitHub confere a cada 15 minutos, então o post pode atrasar um pouco. Se algo falhar, o GitHub avisa por e-mail.
Se um post sair com estado `publicando`, olhe no Instagram se ele foi ao ar antes de mexer.
