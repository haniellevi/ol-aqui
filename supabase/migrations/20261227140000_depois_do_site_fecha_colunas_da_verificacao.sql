-- Etapa 1. APLIQUE SÓ DEPOIS de publicar o site novo (o que usa arquivo_presente).
-- Antes disso, a tela Lojas do painel do site atual para de carregar as verificações pendentes.
-- A sessão de quem está logado deixa de ler criado_ip, valor_hash (nenhuma tela usa) e arquivo_path.
-- Pode rodar de novo.
revoke select on public.perfis_verificacoes from authenticated;
grant select (id, perfil_id, tipo, status, analisado_por, analisado_em, motivo_recusa, criado_em, arquivo_presente)
  on public.perfis_verificacoes to authenticated;
