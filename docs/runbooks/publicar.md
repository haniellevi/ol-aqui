# Publicar o site (passo a passo)

Esta página explica como colocar uma nova versão do site no ar, sem mexer em nada fora do script.

## Regra principal

Publicar só pelo script `scripts/publicar.mjs`. O atalho antigo `deploy:cloudflare` não publica mais: ele pula as checagens e a pasta da versão anterior. Se um comando de publicação não passar por este script, ele não vale.

## Antes de começar

- A pasta de trabalho precisa estar limpa: nenhuma mudança em arquivo que já está no Git e nenhum arquivo novo que o Git ainda não conhece. O script recusa se houver algum (arquivos que o `.gitignore` ignora não contam). Faça commit ou tire o arquivo da pasta antes.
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

## Registro da versão

O script grava o hash das migrações do banco (`supabase/migrations`) junto com a versão. Ele aparece no resumo do ensaio e na mensagem do envio, como `migrações <hash>`. Anote esse hash junto com o registro da publicação: ele diz quais migrações o código desta versão espera. O hash não fica no banco; o script só o mostra.

## Lembrete do Mercado Premiado no celular (chaves)

O lembrete do número do dia chega no celular só se o servidor tiver duas chaves: `PREMIADO_VAPID_PUBLICA` e `PREMIADO_VAPID_PRIVADA`. Sem elas o site funciona igual, o lembrete aparece só no sino e o botão "Ligar lembrete" não aparece.

Gere as duas uma única vez, no seu computador:

```
node -e 'const c=require("node:crypto"),k=c.generateKeyPairSync("ec",{namedCurve:"prime256v1"}).privateKey.export({format:"jwk"}),b=t=>Buffer.from(t,"base64url");console.log("PREMIADO_VAPID_PUBLICA="+Buffer.concat([Buffer.from([4]),b(k.x),b(k.y)]).toString("base64url")+"\nPREMIADO_VAPID_PRIVADA="+k.d)'
```

Antes de cadastrar, confira se as duas são um par. Com elas num arquivo de texto fora do repositório (uma por linha, como o comando acima mostra), rode isto com o caminho dele. A resposta diz só se combinam, sem mostrar as chaves:

```
node --env-file=<caminho-do-arquivo> -e 'const e=process.env;let ok=false;try{const c=require("node:crypto").createECDH("prime256v1");c.setPrivateKey(Buffer.from(e.PREMIADO_VAPID_PRIVADA,"base64url"));ok=c.getPublicKey("base64url")===e.PREMIADO_VAPID_PUBLICA}catch{}console.log(ok?"As chaves combinam.":"As chaves NÃO combinam.")'
```

Se não combinarem, nenhum lembrete chega no celular. Apague o arquivo depois de guardar as chaves no cofre.

- Guarde as duas no cofre do dono e cadastre as duas como segredos do site na Cloudflare. Nunca no repositório, no chat ou num registro.
- **Não troque as chaves depois.** Trocar desliga o lembrete no celular de todo mundo, e cada pessoa precisa ligar de novo. Só troque se a chave privada vazar.
- O banco precisa das migrações do Mercado Premiado antes do código, nesta ordem: `20270102010000`, `20270102020000`, `20270102030000`, `20270102050000`, `20270102060000` e `20270102070000`. A `20270102060000` cria a rotina das 9h às 11h. Sem a `20270102070000`, baixar os dados e apagar a conta dão erro no site novo.
- A `20270102040000` (dúvidas e regulamento) só sobe **depois** do site novo no ar. O passo a passo, e o que fazer se o site precisar voltar, está em `docs/auditoria/mercado-premiado-2027-01.md`.

## Ambiente de desenvolvimento local

As travas de cobrança ficam ligadas quando não há `MDR_AMBIENTE` (padrão seguro). Os arquivos `wrangler` de produção já definem `MDR_AMBIENTE=producao`. No seu computador, para testar cobrança, defina `MDR_AMBIENTE=desenvolvimento` no arquivo de ambiente local (nunca no repositório). Sem essa variável, a cobrança mostra "Pagamento em breve" e o webhook do Asaas responde 503 em desenvolvimento.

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
