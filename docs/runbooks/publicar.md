# Publicar o site (passo a passo)

Esta página explica como colocar uma nova versão do site no ar, sem mexer em nada fora do script.

## Regra principal

Publicar só pelo script `scripts/publicar.mjs`. O atalho antigo `deploy:cloudflare` não publica mais: ele pula as checagens e a pasta da versão anterior. Se um comando de publicação não passar por este script, ele não vale.

## Antes de começar

- A pasta de trabalho precisa estar limpa: nenhuma mudança em arquivo que já está no Git. Arquivos novos que o Git não conhece não contam.
- O commit precisa estar enviado ao GitHub.
- Para produção, a pasta da versão anterior precisa existir e estar fora do Git. Ela guarda a chave que mantém os formulários das abas abertas funcionando. Nunca copie essa chave para o repositório, para um registro ou para um log.

## 1. Ensaio (não envia nada)

Teste primeiro. O ensaio roda as checagens na ordem (tipos, lint, conferência de tela, classes, testes e provas de foto) e faz o build. Para antes de enviar.

```
MDR_SITE_ANTERIOR="<pasta da versão em produção>" npm run publicar:producao -- --commit <sha> --ensaio
```

Use os 7 primeiros caracteres do commit no lugar de `<sha>`. Se alguma checagem falhar, a publicação para ali.

## 2. Envio sem tráfego

Depois do ensaio, rode o mesmo comando sem `--ensaio`. O script mostra a versão e pede que você digite os 7 primeiros caracteres do commit. Só com a confirmação certa ele envia a versão ao Cloudflare, sem ativar tráfego.

```
MDR_SITE_ANTERIOR="<pasta da versão em produção>" npm run publicar:producao -- --commit <sha>
```

## 3. Ativar a versão

Ativar a versão que foi enviada é um passo separado, feito pelo dono, depois de conferir o site. Não há comando de ativação neste script.

## Prévia de teste

`npm run publicar:teste` faz o mesmo caminho com a configuração de teste. Ele recusa a publicação se o prazo de leitura da prévia (`CLOUDFLARE_LEITURA_EXPIRA` em `wrangler.jsonc`) já passou.

## Refazer a pasta da versão anterior

A pasta da versão anterior é necessária para a próxima publicação. Se ela sumir, refaça-a a partir do commit da versão no ar, num caminho fixo e fora do Git:

1. Exporte o commit para uma pasta nova, sem mexer no seu trabalho: `git archive <sha> | tar -x -C <pasta-nova>`.
2. Dentro dela, rode `npm ci`.
3. Defina as chaves públicas de produção do ambiente (vêm do cofre do dono, nunca do repositório).
4. Defina `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` com a chave da versão ativa. Sem ela, os identificadores das ações mudam e as abas abertas precisam ser recarregadas.
5. Compile com `npx opennextjs-cloudflare build --config wrangler.producao.jsonc` e confira que `.next/server/server-reference-manifest.json` existe e que a lista de identificadores de ação bate com a versão ativa. Este passo ainda não foi testado de ponta a ponta: confirme com o dono antes de depender dele.

O caminho absoluto da pasta entra nos identificadores das ações. Por isso ele precisa ser sempre o mesmo. Escolha esse caminho uma vez e registre-o no cofre do dono.

## O que fica com o dono

- Segredos e chaves de produção, configurações do Clerk, Asaas, Turnstile, WhatsApp e DNS.
- A migração no banco, aplicada no editor SQL.
- O login do Wrangler. Nunca salve token no GitHub.
- A ativação do tráfego e a reversão para a versão anterior.
- Onde guardar a pasta da versão anterior e a chave.
