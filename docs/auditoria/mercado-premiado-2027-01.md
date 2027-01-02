# Mercado Premiado (janeiro de 2027)

Ramo `mercado-premiado`. **Só no computador: nada publicado, nada enviado, banco do site sem mudança.** O programa nasce desligado: depois de publicado, ninguém vê nada até o administrador ligar.

## O que foi feito

- **Números da sorte:** pegar o número do dia, publicar, criar loja, pedir no Radar, vender e indicar um amigo.
- **Indicação:** link e QR Code. Mesmo aparelho, mesma internet ou muitos amigos no dia vão para a equipe decidir. WhatsApp que já rendeu não rende de novo, nem com a conta apagada e refeita.
- **Telas:** faixa no Início, Meus números, aviso ao ganhar, página do Mercado Premiado, dúvidas e regulamento.
- **Painel:** período e prêmio, sorteio, suspeitos e regras.
- **Sorteio:** o site busca o resultado da Loteria Federal, mostra a prévia, e uma pessoa da equipe confirma. Se a busca falhar, dá para digitar.
- **Lembrete:** no sino e, para quem ligar, no celular, das 9h às 11h nos dias de pegar número.
- **Dados da pessoa:** "Baixar meus dados" traz a parte do Premiado, sem dizer quem é o amigo. Conta excluída deixa de concorrer, e a foto de quem ganhou sai. Falhas somem depois de 90 dias.

## O que passou

- Testes do site: 1.961 passam, nenhum falha, já com o conserto do link depois do login.
- Testes do banco: 146 passam, em Postgres local com dados fictícios. Entre eles, a jornada inteira: entrar pelo link, confirmar o WhatsApp, pegar número, fechar a lista, sortear, entregar, baixar os dados e excluir a conta.
- Tipos, lint e conferidores de visual e de classes sem erro.
- Telas desenhadas com dados de exemplo e medidas em 360 px, com o programa ligado e desligado.
- Peso do lembrete com 20 mil pessoas: a primeira rodada do dia leva 2,1 segundos, e as outras, 0,4.

## O que não deu para testar

- Notificação chegando num celular de verdade (Android e iPhone).
- As duas rotinas rodando sozinhas no agendador do banco.
- O site lendo a página da Caixa de dentro da Cloudflare. A Caixa pode recusar; nesse caso, o painel avisa e deixa digitar.
- As jornadas com Docker (`npm run test:jornadas`), que não rodam neste computador.
- Login (Clerk) e banco de verdade.

## Ordem para publicar

Cada passo só com o "sim" do Raniel. Parar no primeiro que não conferir.

1. **FEITO em 01/01/2027, no computador: juntar o conserto do link depois do login** (ramo `conserto-caminho-seguro`, commit `fb3f9a23`; junção `91b89c7d`).
   - Conferido: depois de juntar, tudo foi rodado outra vez (tipos, lint, conferidores, testes do site e do banco). Os totais deste documento já são desses testes.
   - **Não juntar** o ramo `conserto-had-hung`: esse conserto já está aqui (commit `da9654c1`).
2. **FEITO em 02/01/2027, 8h27: cópia do banco** (`2027-01-02-antes-do-mercado-premiado`, devolvida num banco de teste: 110 tabelas idênticas). Conferir: a cópia terminou e abre.
3. **FEITO: a versão do site que está no ar** é o Worker `73351276`, commit `3be472b2` (registro da publicação de 29/12/2026). É para ela que se volta. Confirmar na Cloudflare na hora de publicar.
4. **FEITO em 02/01/2027, entre 9h14 e 9h16: seis atualizações do banco** (ensaiadas antes na cópia; 176 mudanças, rotinas e gatilhos idênticos aos do ensaio, programa desligado, as duas rotinas novas rodaram sem erro). A ordem foi: `20270102010000`, `20270102020000`, `20270102030000`, `20270102050000`, `20270102060000`, `20270102070000`.
   - Conferir depois de cada uma: terminou sem erro. Se uma parar por espera, não muda nada: rodar de novo.
   - Conferir no fim: o site que está no ar abre, e dá para entrar e publicar um anúncio. No agendador (`cron.job`), existem `olaki-premiado` e `olaki-premiado-lembrete`.
   - Não se assustar: a tela Hoje pode mostrar "Rotina diária que não rodou" até a manhã seguinte, porque o lembrete só roda às 9h. Some sozinho por volta das 9h35. Se continuar depois disso, a rotina não rodou: conferir.
   - Voltar: não precisa. O site de hoje funciona com elas, e o programa está desligado.
5. **Chaves do lembrete** (`docs/runbooks/publicar.md`). Sem elas, o lembrete fica só no sino.
6. **Enviar o ramo ao GitHub.** O script de publicar recusa um commit que não esteja lá, até no ensaio. O repositório é público: enviar só na hora de publicar, para o conserto do passo 1 não ficar à vista antes de estar no ar.
7. **Publicar o site** pelo `scripts/publicar.mjs`: ensaio, envio e ativação.
   - Conferir: o Início abre igual a hoje; `/mercado-premiado` diz que não está aberto; para a equipe, mostra a prévia; `/admin/premiado` abre; "Baixar meus dados" funciona.
   - Voltar: ativar a versão anotada no passo 3.
8. **Só com o site novo no ar:** `20270102040000` (dúvidas e regulamento).
   - Conferir: a Ajuda não mostra o assunto com o programa desligado, e `/admin/textos` tem o regulamento.
   - Voltar o site depois deste passo: seguir "Se o site precisar voltar".
9. **Publicar o regulamento** e o trecho da política de privacidade (`docs/preparacao-piloto/privacidade-trecho-premiado.md`).
10. **Fazer o que está em "Falta antes de ligar".**
11. **Cadastrar o prêmio e ligar em uma região só**, numa hora calma.
    - Voltar: desligar em `/admin/premiado`, aba Regras. Os números ficam guardados.

Até o site novo entrar, e em qualquer volta de versão, **não abrir** `/admin/configuracoes?grupo=premiado`: o painel antigo liga o programa sem as telas dele.

## Se o site precisar voltar

Vale depois do passo 8, e principalmente se o programa já tiver sido ligado. Se houver lista fechada esperando o ganhador, confirmar antes: o site antigo não tem essa tela.

**Para voltar, nesta ordem:**

1. Desligar o programa em `/admin/premiado`, aba Regras, em todas as regiões.
2. Ocultar o assunto "Mercado Premiado" em `/admin/textos`, aba Ajuda. A versão antiga mostraria links para uma página que não existe.
3. Tirar o lembrete das Notificações, onde o site antigo mostraria o código dele. No editor SQL:

```sql
update public.configuracoes set valor = valor - 'premiado_lembrete' where chave = 'radar.avisos_escolha';
```

4. Ativar a versão anotada no passo 3 da publicação.

**Quando a versão nova voltar ao ar, antes de ligar o programa:**

1. Limpar as contas excluídas nesse meio-tempo. O site antigo exclui a conta sem tirar os dados do Premiado: código do link, aparelhos, e números e sorteios ainda ligados a ela. O comando abaixo faz o mesmo que a exclusão do site novo, só nas contas já excluídas. Conta só bloqueada, ou ainda na Lixeira, não muda: ela pode voltar. Pode rodar mais de uma vez. Foi testado no banco local com dados fictícios (`supabase/testes/947_premiado_dados_pessoa.sql`).

```sql
do $$
declare
  r       record;
  v_fotos text[];
begin
  -- Excluída é a revogada que não está bloqueada: bloquear também põe a conta em contas_revogadas
  for r in select c.usuario_id from public.contas_revogadas c
            where not exists (select 1 from public.contas_bloqueadas b where b.usuario_id = c.usuario_id)
            order by c.usuario_id loop
    select array_agg(e.foto_ganhador_url) into v_fotos from public.premiado_edicoes e where e.ganhador_id = r.usuario_id;
    perform public.premiado_apagar_conta(r.usuario_id);
    perform public.limpeza_enfileirar(v_fotos);
  end loop;
end $$;
```

2. Pôr o lembrete de volta:

```sql
update public.configuracoes set valor = valor || '["premiado_lembrete"]'::jsonb
 where chave = 'radar.avisos_escolha' and jsonb_typeof(valor) = 'array' and not (valor ? 'premiado_lembrete');
```

3. Mostrar de novo o assunto na Ajuda e ligar o programa.

## Falta antes de ligar

- Lembrete chegando num Android e num iPhone de verdade.
- As duas rotinas rodando sozinhas no agendador do banco.
- O site lendo o resultado da Caixa de dentro da Cloudflare. Se a Caixa recusar, dá para digitar no painel.
- A jornada com duas contas de verdade: uma compartilha o link, a outra entra por ele, confirma o WhatsApp, e as duas ganham. Conferir também que o cookie `mdr_indicacao` é apagado no fim do cadastro.
- Citar o Mercado Premiado na lista da tela "Seus dados" (Minha conta > Privacidade). O arquivo já traz os dados; só a frase da tela não fala deles.
- As decisões abaixo.

## Para o Raniel decidir antes de ligar

Cada item foi conferido no código e no banco local.

| # | Decisão | Recomendação | Se não mudar nada |
|---|---|---|---|
| 1 | **Limite de números por pessoa.** Vender, pausar, ou apagar e restaurar um anúncio (ele volta pausado) libera a vaga para publicar outro, e os números ficam. Dá para repetir sem fim. | Pôr um limite em `/admin/premiado`, aba Regras, "Máximo de números por pessoa". Sugestão: 100. Fazer de tudo um pouco no mês dá cerca de 28; sobra para uns 14 amigos. | Fica sem limite, e quem repetir anúncios junta muito mais números que os outros. |
| 2 | **Anúncio recusado depois de denúncia** mantém os números. Já o bloqueado perde. | Deixar assim. Recusado pode ser só um erro de texto; caso grave, a equipe bloqueia. | Recusado mantém, bloqueado perde. |
| 3 | **Anúncio bloqueado por engano** não recebe os números de volta, porque o painel não tem botão de desbloquear. | Deixar assim e bloquear só com certeza. Um botão seria outra obra. | Os números daquele anúncio ficam perdidos. |
| 4 | **Loja apagada e refeita na mesma lista.** O primeiro anúncio da loja nova rende 1, e não 5. Quase não acontece: a loja apagada fica 30 dias na Lixeira, e até lá a pessoa não consegue criar outra. | Deixar assim. Evita apagar a loja para ganhar o bônus de novo. | Rende 1 por anúncio. |
| 5 | **Primeiro anúncio valendo 0.** Se alguém puser 0 nesse ajuste, os outros anúncios também não rendem nada. | Não usar 0. Para não dar bônus, pôr 1. | Hoje vale 5, e está certo. |
| 6 | **Duas frases fora do regulamento:** "Participar é de graça, sem comprar nada nem contratar plano" e "Os números não podem ser vendidos nem passados para outra conta". | Incluir as duas, nos itens 2 e 3. O sistema já funciona assim. | O regulamento sai sem elas. |
| 7 | **Quem muda de região** no meio do mês pode concorrer nas duas. Só importa com duas regiões ligadas. O limite do item 1 soma as duas. | Deixar assim e rever ao ligar a segunda região. | Com uma região só, nada muda. |
| 8 | **Trechos em branco do regulamento.** | Preencher antes do passo 9. | O sistema não deixa publicar o regulamento, e a página diz que ele será publicado antes do início. |
| 9 | **Chaves do lembrete.** | Gerar uma vez só, guardar no cofre e não trocar: trocar desliga o lembrete de todo mundo. | O lembrete fica só no sino. |
