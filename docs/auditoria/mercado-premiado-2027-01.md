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

- Testes do site: 1.937 passam, nenhum falha.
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

1. **Cópia do banco.** Conferir: a cópia terminou e abre.
2. **Anotar a versão do site que está no ar.** É para ela que se volta.
3. **Seis atualizações do banco, nesta ordem, numa hora calma:** `20270102010000`, `20270102020000`, `20270102030000`, `20270102050000`, `20270102060000`, `20270102070000`.
   - Conferir depois de cada uma: terminou sem erro. Se uma parar por espera, não muda nada: rodar de novo.
   - Conferir no fim: o site que está no ar abre, e dá para entrar e publicar um anúncio. No agendador (`cron.job`), existem `olaki-premiado` e `olaki-premiado-lembrete`.
   - Voltar: não precisa. O site de hoje funciona com elas, e o programa está desligado.
4. **Chaves do lembrete** (`docs/runbooks/publicar.md`). Sem elas, o lembrete fica só no sino.
5. **Publicar o site** pelo `scripts/publicar.mjs`.
   - Conferir: o Início abre igual a hoje; `/mercado-premiado` diz que não está aberto; para a equipe, mostra a prévia; `/admin/premiado` abre; "Baixar meus dados" funciona.
   - Voltar: ativar a versão anotada no passo 2.
6. **Só com o site novo no ar:** `20270102040000` (dúvidas e regulamento).
   - Conferir: a Ajuda não mostra o assunto com o programa desligado, e `/admin/textos` tem o regulamento.
   - Voltar o site depois deste passo: antes, ocultar o assunto "Mercado Premiado" em `/admin/textos`, aba Ajuda. A versão antiga mostraria links para uma página que não existe.
7. **Publicar o regulamento** e o trecho da política de privacidade (`docs/preparacao-piloto/privacidade-trecho-premiado.md`).
8. **Cadastrar o prêmio e ligar em uma região só**, numa hora calma.
   - Conferir com duas contas de teste: pegar o número, indicar, ver em Meus números, receber o lembrete no celular.
   - Voltar: desligar em `/admin/premiado`, aba Regras. Os números ficam guardados.

Até o site novo entrar, e em qualquer volta de versão, **não abrir** `/admin/configuracoes?grupo=premiado`: o painel antigo liga o programa sem as telas dele.

O conserto do link depois do login (ramo `conserto-caminho-seguro`) **não está** neste ramo. O Raniel pediu para ele ir na próxima publicação: juntar antes do passo 5.

## Para o Raniel decidir antes de ligar

1. **Anúncios repetidos.** Publicar, vender e publicar de novo rende sempre. Quer um teto de números por pessoa na lista? O ajuste já existe no painel ("Máximo de números por pessoa") e está sem limite.
2. **Anúncio recusado depois de denúncia.** Quando a equipe bloqueia, os números de publicar saem. Quando só recusa, eles ficam. Deve ser igual?
3. **Loja apagada e recomeçada na mesma lista.** Os anúncios novos rendem 1 número cada, e não 5. Está bom assim?
4. **Trechos em branco do regulamento.** O sistema não deixa publicar com eles vazios.
5. **Chaves do lembrete.** Gerar uma vez só e guardar no cofre. Trocar depois desliga o lembrete de todo mundo.
