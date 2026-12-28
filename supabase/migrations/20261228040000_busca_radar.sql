-- Etapa 2 · Busca e Radar (pedras do caminho, anexo técnico 2C).
-- Ordem de subida: depois de 20261227140000. Não depende de outra migração desta etapa.
-- 1) Botão Resolver das buscas sem resultado (Q10): a ação apaga com "returning id", o que exige leitura.
--    Volta só a leitura da coluna id: os termos continuam fechados (20261203035000). Quem decide as linhas
--    é a política "robo buscas vazias admin leitura" (e_admin()).
-- 2) Radar: chave que aposenta o jeito antigo (a loja chama o comprador direto no WhatsApp). Nasce desligada.
--    Só o servidor lê (src/app/radar/actions.ts). Não apaga pedido nem proposta.
-- Repetível: não recria função, gatilho nem política; "on conflict do nothing" não mexe em valor que o dono já mudou.

grant select (id) on public.robo_buscas_vazias to authenticated;

insert into public.configuracoes (chave, valor, grupo, publico, descricao) values
  ('radar.contato_direto_aposentado', 'false'::jsonb, 'radar', false,
   'Radar: pedido do jeito antigo (loja chama o comprador direto no WhatsApp) não recebe proposta nova. Ligada = aposentado.')
on conflict do nothing;
