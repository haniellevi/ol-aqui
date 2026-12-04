# Novo frontend — pesquisa de skills e análise do design atual

Data: 04/12/2026 · Worktree: `.claude/worktrees/design-novo-frontend` · Ramo: `worktree-design-novo-frontend` (saiu da main real, `f1855b3`, PR #210)

Este arquivo guarda **o que foi encontrado**. O que fazer com isso está em
[docs/superpowers/specs/2026-12-04-novo-frontend-design.md](../superpowers/specs/2026-12-04-novo-frontend-design.md).

---

## 1. Skills de design para Claude Code

Pesquisa feita em 04/12/2026 (busca na web + conferência direta no GitHub com o `gh`).
Estrelas mudam todo dia; valem como ordem de grandeza.

| Skill | Repositório | Estrelas | Licença | Na sua máquina? | Para que serve |
|---|---|---|---|---|---|
| Impeccable | `pbakaus/impeccable` | 121 mil | Apache-2.0 | **Sim** (plugin) | Vocabulário de design: planejar (`shape`), avaliar (`critique`, `audit`), enxugar (`distill`), adaptar a telas (`adapt`), acabamento (`polish`) |
| Taste Skill | `Leonxlnx/taste-skill` | 125 mil | MIT | **Sim** (`design-taste-frontend`) | Direção de arte para sites de empresa e páginas de venda; confere o resultado num navegador |
| frontend-design | `anthropics/skills` | 204 mil (o repositório todo) | — | **Sim** (plugin) | A skill oficial da Anthropic; base rápida e barata |
| Designer Skills | `Owl-Listener/designer-skills` | 3,6 mil | MIT | **Sim** (coleção: `responsive-design`, `navigation-patterns`, `visual-hierarchy`, `heuristic-evaluation`…) | Método de designer: pesquisa, hierarquia, navegação, avaliação |
| Web Interface Guidelines | `vercel-labs/agent-skills` | 35 mil | — | **Sim** (`web-design-guidelines`) | Juiz: confere a tela contra uma lista de boas práticas |
| Tastemaker | (local) | — | — | **Sim** | Já foi usada aqui em 10/11 (`docs/PLANO-OTIMIZACAO-TASTEMAKER-2026-11-10.md`) |
| ui-consistency | (plugin) | — | — | **Sim** | Trava: tela nova sai igual às vizinhas |
| **UI/UX Pro Max** | `nextlevelbuilder/ui-ux-pro-max-skill` | 158 mil | MIT | **Não** | Gera um sistema de design inteiro a partir do tipo de negócio (tem a categoria "Marketplace P2P") |
| Bencium | `bencium/bencium-marketplace` | 509 | MIT | Não | Duas variantes (ousada / controlada). Pouco usada; não recomendo |

**Conclusão:** das mais citadas, só falta a **UI/UX Pro Max**.

### Por que eu não instalei

1. A pasta de skills e de plugins está protegida nesta sessão (bloqueio de escrita). É uma trava de segurança e eu não devo contorná-la.
2. É código de terceiros que roda na sua máquina (a Pro Max usa scripts em Python). Essa decisão é sua.

Para instalar, rode no terminal (fora desta conversa):

```bash
claude plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
```

```bash
claude plugin install ui-ux-pro-max@ui-ux-pro-max-skill
```

Ela exige Python 3. Depois de instalar, abra uma conversa nova para a skill aparecer.

### O que os testes de terceiros dizem (relatos de blog, não medição nossa)

- Impeccable: melhor em julgamento de design para produto (app), não só página de venda.
- UI/UX Pro Max: a mais ampla, porém mais lenta e mais cara em uso.
- Taste Skill: feita para site de empresa; pede "entrada animada" no topo da página — isso **bate de frente** com a regra 10 do nosso `DESIGN.md` (sem animação de entrada).
- frontend-design: a mais rápida; resultado costuma precisar de acabamento.

Fontes: [Snyk](https://snyk.io/articles/top-claude-skills-ui-ux-engineers/) · [Builder.io](https://www.builder.io/blog/claude-skills-for-designers) · [UX Planet (teste de 3 skills)](https://uxplanet.org/i-tested-3-claude-code-skills-for-web-design-which-one-is-best-521137220dc1) · [Bitdoze](https://www.bitdoze.com/best-ai-skills-for-web-design/) · [guia de P. Pillitteri](https://pasqualepillitteri.it/en/news/576/claude-code-skills-design-uiux-guide)

---

## 2. O projeto hoje (lido na main real)

- 109 telas (`page.tsx`), 44 peças em `src/components/ui`, Next.js 15, React 19, Tailwind 4, peças shadcn sobre Base UI.
- `DESIGN.md` (427 linhas) é a fonte única. Ondas 0 a 4 feitas; **falta a onda 5 (painel admin)**.
- Conferidor (`npm run design:conferir`) com 16 dívidas registradas — o sistema está bem cuidado.
- Regras que o `DESIGN.md` impõe e que pesam nesta conversa:
  - público que decide: celular Android de entrada, 360 px, internet fraca, "dona Maria, 62 anos";
  - **sem animação de entrada, sem modo escuro, sem biblioteca nova sem o seu "sim"**;
  - "Nunca refazer o site inteiro": cada onda é pequena e testável.
- Quebras de tela usadas no código: `md:` 283 vezes, `sm:` 265, `lg:` 43, `xl:` 18. Ou seja, **quase tudo foi pensado até o tablet; pouco para tela grande**.

---

## 3. O site real em três telas

Olhei `mercadodaregiao.com.br` sem login, em 360 px (celular), 768 px (tablet) e 2093 px (seu monitor).
Telas vistas: Início, Radar, categoria Veículos, uma loja, Planos. **Não vi:** área logada, anunciar, página de anúncio (não havia anúncio no ar), painel admin.

### O que está bom

- Sem rolagem lateral em nenhum tamanho.
- Cores, letra e botões coerentes entre as telas. Dá para ver que existe um sistema.
- A tela "Como funciona o Radar" é a mais limpa do site: três passos e um botão.
- Estados vazios sempre oferecem uma saída.

### Problemas, do mais grave ao menos grave

1. **O Início está vazio e não diz o que o site é.** Quem chega vê uma busca, um botão "Pedir no Radar" e uma caixa "Seu anúncio pode ser o primeiro". Não existe uma frase dizendo a promessa ("encontre por perto ou peça e receba ofertas"). Com poucos anúncios no ar, a tela inteira é um aviso de vazio. Nenhum acabamento resolve isso: é a estrutura.
2. **Dois botões laranja na mesma tela** (Início: "Pedir no Radar" e "Continuar"), e "Pedir no Radar" aparece duas vezes (laranja em cima, beringela embaixo). Quebra a regra "um laranja por tela" do próprio `DESIGN.md`.
3. **"Continuar" não diz continuar o quê.** Botão laranja solto, sem contexto.
4. **O tablet é um celular esticado.** Em 768 px a barra de baixo continua, o conteúdo fica numa coluna só e sobra tela dos dois lados.
5. **No computador o conteúdo fica pequeno e perdido.** Coluna de ~1250 px com letra de 14 px no meio de uma tela de 2093 px; a página de Planos ocupa um terço da largura.
6. **Botão de categorias só com ícone no celular.** Quebra a regra "ícone sempre com palavra".
7. **Medido no Início em 360 px:** 3 alvos de toque menores que 44 px (de 51) e 7 textos menores que 13 px.
8. **O aviso de cookies cobre a parte de baixo** e disputa espaço com a barra de navegação e o botão de WhatsApp da loja.
9. **Muitas caixas dentro de caixas.** Cartão com borda dentro de fundo cinza, com outro cartão dentro. Para "minimalista", é o primeiro lugar para cortar.

### O que isso quer dizer

O problema não é a "pele" (cores, letra, botões) — ela já foi arrumada nas ondas 0 a 4.
O problema é a **estrutura**: o que aparece primeiro, quantas coisas pedem atenção e como a tela se reorganiza quando cresce.
