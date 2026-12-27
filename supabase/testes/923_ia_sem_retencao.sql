-- Teste da chave que manda a Lia pedir provedor sem guarda de dados (robo.exigir_sem_retencao).
\set ON_ERROR_STOP on
begin;

do $$
begin
  assert (select count(*) from public.configuracoes where chave = 'robo.exigir_sem_retencao') = 1,
    'a chave de retenção deve existir uma vez';
  assert (select valor from public.configuracoes where chave = 'robo.exigir_sem_retencao' and microrregiao_id is null) = 'true'::jsonb,
    'a chave deve nascer ligada';
  assert (select publico from public.configuracoes where chave = 'robo.exigir_sem_retencao' and microrregiao_id is null) = false,
    'a chave não pode ser pública (só o servidor lê)';
  assert (select grupo from public.configuracoes where chave = 'robo.exigir_sem_retencao' and microrregiao_id is null) = 'ia',
    'a chave deve ficar no grupo de IA do painel';
end $$;

commit;
