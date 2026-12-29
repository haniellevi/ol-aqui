# Etapa 2 · Tirar as pedras do caminho (28/12/2026)

Ramo `etapa-2-caminho`. **Só no computador: nada publicado, nada enviado, banco do site sem mudança.**

## O que muda para quem usa

**Entrar e voltar**
- Coração, "Conversar" e "Denunciar" sem conta: a tela de entrar diz o motivo e, depois, a pessoa volta ao anúncio. Salvar e conversar continuam sozinhos; denunciar só abre o formulário.
- "Entrar" do cabeçalho volta para a página em que a pessoa estava.
- Conta em exclusão vai direto para o aviso, sem girar em círculo.
- Confirmação do celular com "Preciso de ajuda" e "Tentar de novo".
- Região ou cidade nova pede o DDD.

**Foto e anúncio**
- Uma foto com erro não trava as outras, e o erro diz qual foto foi.
- "Cadastrar com a Lia pela foto" também no primeiro anúncio.
- Quem tem um rascunho cai direto no passo em que parou; "Voltar" leva à lista.
- Anúncio bloqueado mostra o motivo e "Falar com a equipe".
- Se a Lia falhar, o texto e a foto ficam no campo, com "Tentar de novo".
- A verificação da loja começa por "Sua loja tem CNPJ?".

**Busca e Radar**
- O pedido do Radar fica guardado enquanto a pessoa escreve (2 horas). Quem chega com outra busca não recebe o texto antigo.
- A busca responde na hora e oferece "Usar esses filtros"; avisa a palavra que não achou.
- Pedido sem proposta mostra "Ninguém respondeu ainda" e "Pedir de novo".
- Aviso do WhatsApp ensina a responder SAIR.
- O botão "Resolver" das buscas sem resultado volta a funcionar.

**Senha**
- A tela de entrar não explica mais senha. Ela funciona com e sem senha.

## Regras novas, todas desligadas

| Chave | Valor | O que faz ligada | Recomendado |
|---|---|---|---|
| `whatsapp.codigos_por_numero_dia` | 0 | teto de códigos por número no dia | 5 |
| `whatsapp.codigos_por_conta_dia` | 0 | teto de códigos por conta no dia | 10 |
| `denuncia.exigir_whatsapp` | desligada | só quem confirmou o celular denuncia | ligar |
| `radar.contato_direto_aposentado` | desligada | pedido antigo não recebe proposta nova | ligar |

Já vale sem chave: ninguém denuncia o próprio anúncio.

## Ficou pela metade

- O motivo na tela de entrar só aparece para salvar, conversar e denunciar.
- SAIR sem número identificado vira registro de falha; ninguém é desligado. Falta o teste com um celular de verdade.
- O teste de robô ganhou "Tentar de novo", mas o número digitado não é guardado se a página recarregar.
- Busca que entende: sem teto diário por região.
- Denúncia: falta limite por dia, aviso à equipe e reabertura.
- "Ninguém respondeu" não tem botão de dar mais prazo.
- Parte dos textos do Radar ainda fala em chamar no WhatsApp (ajustar antes de ligar a chave).
- O link de e-mail da verificação da loja leva à tela de foto.

## Banco: três atualizações esperando

`20261228010000_codigo_whatsapp.sql`, `20261228020000_denuncias.sql` e `20261228040000_busca_radar.sql`.

Ordem na publicação: cópia do banco, **migrações primeiro, site depois**. O site antigo continua funcionando entre as duas.

## Como foi conferido

- Testes do site: 1.702 passam, nenhum falha (depois da segunda revisão, 28/12 à tarde).
- Testes do banco: 131 passam, em Postgres local com dados fictícios.
- Tipos, lint, conferidor de visual e compilação do Next sem erro.
- Telas novas desenhadas com dados de exemplo e medidas em 360 px. O site não foi aberto rodando de verdade (sem chaves neste computador).
- Revisão independente do código; os defeitos apontados foram corrigidos.

## Segunda revisão (28/12, à tarde)

Seis revisores e conferentes independentes. Consertado, ainda **sem commit** nesta pasta:

- Ajudante da loja não consegue mais denunciar o anúncio da própria loja (antes só o dono era barrado).
- Conta na lixeira não pede código do WhatsApp, e a tela "conta em exclusão" não fica mais indo e voltando.
- Rascunho do Radar fica só na aba aberta; só vai para o aparelho quando a pessoa sai para entrar na conta.
- Busca que entende: a resposta guardada de uma região não serve para outra.
- Lia: resposta cortada fica marcada como interrompida; quem fechou antes de começar não gasta uma chamada de IA; a foto não some se não der para salvar no anúncio.
- Anúncio bloqueado agora diz para falar com a equipe (mostrar o motivo é decisão do Raniel).
- "Pular" fica desligado enquanto a foto da loja é preparada; tetos de código do WhatsApp aceitam até 9999.

Ficou como estava: "Criar anúncio" com um só rascunho abre esse rascunho; tentar de novo na Lia pode repetir a pergunta no histórico; a chave `denuncia.exigir_whatsapp` só pode ser ligada **depois** do site novo.

Rodado em 29/12: tipos, lint, visual, classes, 1.702 testes do site, 131 do banco, 15 provas de foto (fora do sandbox, que deixa o navegador sem internet) e a compilação. Ainda não rodado: `test:jornadas` (não roda neste computador).

## Também neste ramo

O conserto do erro "had hung" da Cloudflare (commit `da9654c1`), pedido para a próxima publicação. Ele muda o `wrangler` e a rota da Lia juntos: não publicar um sem o outro.

## Falta antes de publicar

- Conferir no site: envio de várias fotos, "Tentar de novo" da Lia, "Falar com a equipe".
- Raniel: mandar SAIR do próprio celular e, na senha, mudar a chave no Clerk de teste (conferimos) e depois no de verdade.
