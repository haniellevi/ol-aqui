# Etapa 1, "Proteger o que já está no ar", 27/12/2026

Programada e testada no computador, com dados fictícios. Em 28/12 entraram no ar a correção dos Termos, as 13 primeiras migrações e o **site novo** (abaixo). Ramo `etapa-1-proteger`, a partir de `9cd0e49e`, enviado ao GitHub; ainda não juntado na `main`.

## Ordem para publicar (cada passo com o "sim" do Raniel)

1. Cópia nova do banco, se houver mudança depois da cópia de 27/12, 14h47.
2. Migrações de `20261227010000` a `20261227130000`, uma por uma, na ordem do nome. Cole cada arquivo entre `begin;` e `commit;`: se der erro, nada daquele arquivo fica pela metade.
3. Site, pelo `scripts/publicar.mjs` (ver [`docs/runbooks/publicar.md`](../runbooks/publicar.md)).
4. Só depois do site no ar: migração `20261227140000` (fecha a leitura do caminho dos arquivos de verificação). Aplicada antes, a tela Lojas do site antigo dá erro. Em seguida, abrir a tela Lojas e conferir.
5. Textos legais novos ([Política v10](../preparacao-piloto/privacidade-v10.md) e [Termos v5](../preparacao-piloto/termos-v5.md)), depois da revisão do advogado. Eles descrevem o site novo.
6. Ligar as chaves que o dono quiser.

Publicado à parte, em 28/12, com o "sim" do Raniel: **Termos versão 4**, que só preenche o item 13 (antes mostrava "[a preencher]"). Sem revisão de advogado. Conferido no site.

## Passos 1 e 2 feitos (28/12, com o "sim" do Raniel)

- Cópia nova do banco às 07h10, testada: 106 tabelas idênticas, 184 ligações inteiras.
- Revisão das 13 migrações contra o site no ar e ensaio sobre a cópia: nenhum dado antigo mudou.
- **13 migrações aplicadas** no banco do site, uma por uma, sem erro (152 → 165). A `20261227140000` **não** foi aplicada.
- Depois: mesmas 6 contas, 3 anúncios e 3 lojas; 1 administrador principal; 24 rotinas ativas; 33 páginas públicas respondendo como antes; 15 telas do painel e da conta abrindo sem erro.
- Falta conferir a primeira execução de `olaki-saude-falhas` (minuto 35 de cada hora) e de `olaki-limpar-diario-cron` (05h30 UTC).
- Enquanto a Política nova não entra: quem apagar a conta tem as mensagens guardadas até 180 dias, visíveis para a outra parte. Em 28/12 não havia nenhuma conversa.
- Faltam os passos 3 a 6: site, migração `20261227140000`, textos legais e chaves.

## Passo 3 feito (28/12, com o "sim" do Raniel)

- Antes: a tela Equipe não conseguiria ler quem pode abrir documentos (o usuário logado não tem acesso à coluna). Consertado, com teste.
- Testes: 1.659 do site e 15 de fotos, sem falha. Seis testes dos rascunhos legais estavam quebrados desde 27/12 e foram consertados.
- Publicado o commit `0588b309` pelo `scripts/publicar.mjs`: versão `09c19d20-522f-49af-9ee9-9294a116505d`, ligada às 08h49.
- Antes de ligar, com 0% de visitantes: 33 páginas públicas e 18 telas do painel e da conta, sem erro.
- Depois de ligar: 33 páginas respondendo como antes, arquivos carregando, nenhuma falha nova no banco e a Lia respondendo uma pergunta real.
- **Para voltar:** versão anterior `557cd6a9-c3b8-49a2-8260-e2a0dcf667b3`. O site antigo funciona com o banco novo (foi o que ficou no ar entre os passos 2 e 3).
- A chave antiga dos formulários se perdeu: quem estava com o site aberto na troca precisa atualizar a página.
- Aviso aberto "rotina não rodou": é a `olaki-limpar-diario-cron`, nova; deve sumir depois da primeira execução (05h30 UTC de 29/12).
- Faltavam os passos 4 a 6: migração `20261227140000`, textos legais e chaves.

## Passo 4 feito (28/12, 09h04, com o "sim" do Raniel)

- Cópia nova antes (`2026-12-28-antes-de-fechar-colunas`, também no SSD), devolvida num banco local: 110 tabelas idênticas, 185 ligações sem linha solta.
- **Migração `20261227140000` aplicada** (165 → 166). Quem está logado não lê mais `arquivo_path`, `valor_hash` e `criado_ip` das verificações.
- Depois: tela Lojas e outras 8 telas sem aviso de erro. Não havia nenhuma linha em `perfis_verificacoes`.
- **Voltar ao site antigo agora deixa a tela Lojas com erro nas verificações.** Se precisar voltar, antes: `grant select on public.perfis_verificacoes to authenticated;`.
- Uma falha `leitura_banco` foi anotada às 08h54 (antes desta migração), origem ainda não identificada.
- Faltam os passos 5 e 6: textos legais e chaves.

Já conferido em 27/12: existe 1 administrador principal, válido e em uso, e o agendador do banco está ligado.

## Ensaio da publicação (27/12, só no computador)

Sobre a cópia do banco, num banco descartável em memória, apagado no fim.

- As 14 migrações aplicam sem erro, e aplicar tudo de novo não muda nada.
- Nenhum dado antigo é alterado ou apagado: entram 7 chaves novas e seus 7 registros, 4 tabelas vazias e 4 colunas.
- Com o site atual, o visitante e o usuário logado só perdem chamadas que o site não usa (funções de categoria e `config`).
- O administrador principal continua adicionando, mudando e tirando a equipe.
- As 10 palavras bloqueadas continuam barrando.
- Não coberto pelo ensaio: o editor SQL do Supabase, o agendador de verdade e as permissões exatas do usuário do banco no ar.

## Chaves novas no painel

| Chave | Nasce | Para que serve |
|---|---|---|
| `documentos.acesso_restrito` | desligada | só o administrador principal e quem ele marcar abrem documentos |
| `conversas.radar_exige_plano` | desligada | loja sem plano lê a conversa de proposta, mas não responde |
| `conversas.leitura_apos_decisao_dias` | 0 | dias em que a equipe ainda lê uma conversa denunciada já decidida |
| `whatsapp.exigir_confirmacao` | ligada | exige WhatsApp confirmado para anunciar, pedir, propor e abrir loja |
| `robo.exigir_sem_retencao` | ligada | a Lia só usa provedor de IA que não guarda a conversa. Conferir no OpenRouter que os modelos usados têm provedor assim |
| `radar.whatsapp_texto_versao` | `avisos-whatsapp-v1` | versão do texto de aviso que a pessoa aceitou |
| `falhas.rotina_sem_rodar_horas` | 48 | quando avisar que uma rotina diária parou |

## Testes no computador

| Checagem | Resultado |
|---|---|
| Testes do site | 1.658 de 1.658 |
| Banco | 128 passam, 1 pulada (precisa do `pg_cron`) |
| Tipos, lint, conferência de tela e de classes | sem erro |

## O que muda para a equipe

- Só o administrador principal muda ou tira quem é da equipe, em qualquer papel, e só ele cria administrador.
- Administrador comum ainda pode adicionar alguém novo (ou reativar quem saiu) em outro papel.
- Conta e loja de quem é da equipe: só o administrador principal mexe (a própria pessoa continua editando o próprio cadastro).
- O identificador de uma conta só é trocado pelo sistema.
- Quem não tem permissão de documentos vê a fila de verificação, mas não abre os arquivos.

## Não testado

- Nada foi testado no site no ar. No banco do site só houve leitura (a cópia).
- Tarefas agendadas (`pg_cron`): o banco de teste não tem a extensão.
