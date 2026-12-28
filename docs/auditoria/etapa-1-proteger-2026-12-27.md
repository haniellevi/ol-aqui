# Etapa 1, "Proteger o que já está no ar", 27/12/2026

Programada e testada só no computador, com dados fictícios. **O código não foi publicado, enviado ao GitHub nem aplicado no banco do site** (a única coisa no ar é a correção dos Termos, abaixo). Ramo local `etapa-1-proteger`, a partir de `9cd0e49e`.

## Ordem para publicar (cada passo com o "sim" do Raniel)

1. Cópia nova do banco, se houver mudança depois da cópia de 27/12, 14h47.
2. Migrações de `20261227010000` a `20261227130000`, uma por uma, na ordem do nome. Cole cada arquivo entre `begin;` e `commit;`: se der erro, nada daquele arquivo fica pela metade.
3. Site, pelo `scripts/publicar.mjs` (ver [`docs/runbooks/publicar.md`](../runbooks/publicar.md)).
4. Só depois do site no ar: migração `20261227140000` (fecha a leitura do caminho dos arquivos de verificação). Aplicada antes, a tela Lojas do site antigo dá erro. Em seguida, abrir a tela Lojas e conferir.
5. Textos legais novos ([Política v10](../preparacao-piloto/privacidade-v10.md) e [Termos v5](../preparacao-piloto/termos-v5.md)), depois da revisão do advogado. Eles descrevem o site novo.
6. Ligar as chaves que o dono quiser.

Publicado à parte, em 28/12, com o "sim" do Raniel: **Termos versão 4**, que só preenche o item 13 (antes mostrava "[a preencher]"). Sem revisão de advogado. Conferido no site. Nada mais desta etapa foi publicado.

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
