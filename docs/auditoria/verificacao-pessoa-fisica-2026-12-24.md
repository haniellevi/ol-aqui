# Verificação de loja sem CNPJ no ar, 24/12/2026

Publicada com o "sim" do Raniel, que decidiu não esperar a revisão de advogado. Ordem: política de privacidade v9, migração do banco, "Sempre usar HTTPS" na Cloudflare e, por fim, o site.

| Item | Registro |
|---|---|
| Worker | `mercado-regiao-producao`, versão `557cd6a9-c3b8-49a2-8260-e2a0dcf667b3`, 100% do tráfego |
| Versão anterior (para voltar) | `ac31ec82-d773-4e20-9d9e-8712e220de7b` |
| Compilação | `tf3VPVcdxKSkGoRhYFYDA`, versão do aplicativo `64d7d1b6-ced1-4e53-901f-cb8b7746be08` |
| Pasta da versão ativa (`MDR_SITE_ANTERIOR` da próxima) | `~/.cache/mdr-verificacao.T6Y3sjNb/release` |
| Base | cópia da versão anterior mais o commit `7b33ef6` (ramo `verificacao-loja-pessoa-fisica`, 38 arquivos), sem conflito |
| Banco | migração `20261224010000_verificacao_loja_pessoa_fisica`, aplicada antes do site |

Testes: 1.445 do site, 116 do banco e 14 das telas passaram, além de lint, tipos e design. 227 de 227 ações e 481 arquivos estáticos mantidos; 29 vínculos iguais. Ensaio com 0% do tráfego antes de ativar.

A pasta principal (`codex/auditoria-feira`) recebeu os mesmos 38 arquivos em 24/12, depois da publicação. `src`, `public`, `supabase`, `scripts` e `tests` ficaram iguais aos da versão no ar. Cópia dos 27 arquivos alterados, como estavam antes: `_lixeira/antes-verificacao-pf-2026-12-24.tar.gz` (fora do Git). O mesmo código está em commit no ramo `verificacao-loja-pessoa-fisica` (`7b33ef6`).

Não testado: envio real de documento com uma conta e a decisão da equipe.
