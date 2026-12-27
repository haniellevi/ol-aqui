# Etapa 1, "Proteger o que já está no ar", 27/12/2026

Programada e testada só no computador, com dados fictícios. **Nada foi publicado, enviado ao GitHub nem aplicado no banco do site.** Ramo local `etapa-1-proteger`, a partir de `9cd0e49e`.

## Ordem para publicar (cada passo com o "sim" do Raniel)

1. Cópia nova do banco.
2. Confirmar que existe um administrador principal (`perfis.e_super_admin`). Sem ele, ninguém cria nem tira administrador pelo painel.
3. Conferir se o agendador do banco (`pg_cron`) está ligado.
4. Textos legais revisados.
5. Migrações, uma por uma, na ordem do nome: de `20261227010000` a `20261227130000`. Antes da `060000`, conferir no banco do site as funções que ela recria e a lista de palavras bloqueadas.
6. Site, pelo `scripts/publicar.mjs` (ver [`docs/runbooks/publicar.md`](../runbooks/publicar.md)).
7. Só depois, ligar as chaves que o dono quiser.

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
| Testes do site | 1.656 de 1.656 |
| Banco | 128 passam, 1 pulada (precisa do `pg_cron`) |
| Tipos, lint, conferência de tela e de classes | sem erro |

## O que muda para a equipe

- Só o administrador principal muda ou tira quem é da equipe, em qualquer papel, e só ele cria administrador.
- Administrador comum ainda pode adicionar alguém novo (ou reativar quem saiu) em outro papel.
- Conta e loja de quem é da equipe: só o administrador principal mexe (a própria pessoa continua editando o próprio cadastro).
- O identificador de uma conta só é trocado pelo sistema.
- Quem não tem permissão de documentos vê a fila de verificação, mas não abre os arquivos.

## Não testado

- Nada foi testado no site no ar nem no banco do site.
- Tarefas agendadas (`pg_cron`): o banco de teste não tem a extensão.
