\set ON_ERROR_STOP on
-- Só dados sintéticos, em transação local. Não há provedor de pagamentos neste ensaio.
begin;
select set_config('olaki.sistema','1',true);
select set_config('teste.hoje',((now() at time zone 'America/Fortaleza')::date)::text,true);
select set_config('teste.regiao',(select id::text from public.microrregioes where slug='corrente-pi'),true);
insert into public.microrregioes(slug,nome) values ('outra914','Outra região');

insert into public.perfis(id,nome,cidade,microrregiao_id,e_admin,e_super_admin)
select 'user_'||chave||'914','Conta '||chave,'Corrente',r.id,chave in ('master','admin'),chave='master'
from unnest(array['master','admin','loja','pf','outra','paga','cupom','teste','semloja']) chave
join public.microrregioes r on r.slug=case when chave='outra' then 'outra914' else 'corrente-pi' end;
insert into public.vitrines_lojas(dono_id,microrregiao_id,nome,cidade,slug,tipo,plano,
                                 plano_expira_em,teste_expira_em)
select id,microrregiao_id,nome,cidade,replace(id,'_','-'),
       (case when id='user_pf914' then 'pf' else 'loja' end),
       case id when 'user_pf914' then 'pf_gratis' when 'user_paga914' then 'slim'
          when 'user_teste914' then 'teste' else 'loja_gratis' end,
       case when id='user_paga914' then now()+interval '1 day' end,
       now()+interval '1 hour'
from public.perfis where id in ('user_loja914','user_pf914','user_outra914','user_paga914','user_cupom914','user_teste914');
update public.vitrines_lojas set verificacao_estado='aprovada',selo_loja_verificada=true where dono_id='user_loja914';
insert into public.voucher_campanhas(codigo,duracao_dias) values ('CONTA914',90);
set local role authenticated;
select set_config('request.jwt.claim.sub','user_cupom914',true);
select public.resgatar_voucher('CONTA914');

-- Um pedido ainda sem emissão e outra cobrança já emitida precedem a campanha.
select set_config('request.jwt.claim.sub','user_loja914',true);
select set_config('teste.pedido',pagamento_id::text,true) from public.pedir_assinatura('full',1);
reset role;
insert into public.pagamentos(vitrine_id,microrregiao_id,tipo,plano_codigo,valor_centavos,asaas_cobranca_id)
select id,microrregiao_id,'assinatura','slim',4990,'pay_ficticio914' from public.vitrines_lojas where dono_id='user_loja914';
select set_config('teste.emitido',id::text,true) from public.pagamentos where asaas_cobranca_id='pay_ficticio914';
select set_config('teste.pagamentos',jsonb_agg(to_jsonb(p) order by id)::text,true) from public.pagamentos p \g /dev/null
select set_config('teste.contratos',jsonb_agg(to_jsonb(v) order by id)::text,true) from public.vitrines_lojas v \g /dev/null
select set_config('teste.cupons',jsonb_agg(to_jsonb(a) order by id)::text,true) from public.voucher_atribuicoes a \g /dev/null

set local role authenticated;
select set_config('request.jwt.claim.sub','user_admin914',true);
do $$ begin
  assert not exists(select 1 from public.campanhas_gratuidade), 'implantação alterou a oferta';
  assert not has_table_privilege('authenticated','public.campanhas_gratuidade','INSERT, UPDATE, DELETE, TRUNCATE');
  assert not has_function_privilege('anon','public.configurar_gratuidade(uuid,date,date,boolean,text)','EXECUTE');
  assert not has_function_privilege('anon','public.minha_gratuidade()','EXECUTE');
  assert not has_function_privilege('authenticated','public.gratuidade_da_loja(public.vitrines_lojas,timestamptz)','EXECUTE');
  begin
    perform public.configurar_gratuidade(current_setting('teste.regiao')::uuid,current_date,current_date+2,true,'full');
    raise exception 'admin comum concedeu benefício';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','user_master914',true);
do $$ declare
  reg uuid:=current_setting('teste.regiao')::uuid; hoje date:=current_setting('teste.hoje')::date; c record;
begin
  for c in select * from (values
    (hoje+1,hoje,'full'), (hoje-2,hoje-1,'full'), (hoje,'infinity'::date,'full'),
    (null,hoje,'full'), (hoje,hoje,'teste'), (hoje,hoje,'promocional'), (hoje,hoje,'loja_gratis')
  ) teste(inicio,fim,plano) loop
    begin
      perform public.configurar_gratuidade(reg,c.inicio,c.fim,true,c.plano);
      raise exception 'configuração inválida gravada';
    exception when invalid_parameter_value then null; end;
  end loop;
  perform public.configurar_gratuidade(reg,hoje+1,hoje+90,true,'full');
  assert (select count(*)=1 from public.campanhas_gratuidade);
end $$;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ begin assert not exists(select 1 from public.campanhas_gratuidade), 'campanha futura exposta'; end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_loja914',true);
do $$ begin
  assert not exists(select 1 from public.minha_gratuidade());
  assert exists(select 1 from public.opcoes_assinatura());
end $$;
select set_config('request.jwt.claim.sub','user_master914',true);
select public.configurar_gratuidade(current_setting('teste.regiao')::uuid,current_setting('teste.hoje')::date,
  current_setting('teste.hoje')::date+89,true,'full');
do $$ begin
  begin
    perform public.configurar_gratuidade(current_setting('teste.regiao')::uuid,current_setting('teste.hoje')::date+1,
       current_setting('teste.hoje')::date+90,false,'full');
    raise exception 'aba antiga pausou a janela nova';
  exception when invalid_parameter_value then null; end;
  begin
    update public.planos set acesso_radar=false where codigo='full';
    raise exception 'retirou Radar de campanha vigente';
  exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
do $$ begin assert (select count(*)=1 from public.campanhas_gratuidade where fim-inicio=89); end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','user_loja914',true);
do $$ begin
  assert (select plano_codigo='full' and fim-inicio=89 from public.minha_gratuidade());
  assert (select codigo='full' and limite_anuncios is null and acesso_radar from public.meu_plano());
  assert public.tem_plano_pago() and public.propostas_restantes() is null;
  assert not exists(select 1 from public.opcoes_assinatura());
  assert public.cobranca_pode_seguir(current_setting('teste.pedido')::uuid) like '%gratuita%';
  assert public.cobranca_pode_seguir(current_setting('teste.emitido')::uuid) is null;
  begin
    perform public.pedir_assinatura_site('slim',1,4990);
    raise exception 'novo pedido durante campanha';
  exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claim.sub','user_paga914',true);
do $$ begin
  assert (select codigo='full' from public.meu_plano());
  assert (select plano='slim' and vence_em=now()+interval '1 day' from public.minha_assinatura());
end $$;
select set_config('request.jwt.claim.sub','user_cupom914',true);
do $$ begin
  assert (select codigo='full' from public.meu_plano());
  assert (select codigo='CONTA914' from public.meu_promocional());
end $$;
select set_config('request.jwt.claim.sub','user_teste914',true);
do $$ begin assert not public.tem_plano_pago(),'campanha ignorou selo'; end $$;
do $$ declare chave text; begin
  foreach chave in array array['user_pf914','user_outra914','user_semloja914'] loop
    perform set_config('request.jwt.claim.sub',chave,true);
    assert not exists(select 1 from public.minha_gratuidade());
    assert not exists(select 1 from public.meu_plano() where codigo='full');
    if chave<>'user_semloja914' then assert exists(select 1 from public.opcoes_assinatura()); end if;
  end loop;
end $$;
reset role;
do $$ declare v public.vitrines_lojas; meia_noite timestamptz; motivo text;
begin
  begin
    perform public.reservar_criacao_asaas(current_setting('teste.pedido')::uuid,'sandbox');
    raise exception 'reserva financeira feita durante campanha';
  exception when invalid_parameter_value then
    get stacked diagnostics motivo=pg_exception_detail;
    assert motivo='gratuidade_regional';
  end;
  assert not exists(select 1 from public.asaas_criacoes where pagamento_id=current_setting('teste.pedido')::uuid);
  assert (select jsonb_agg(to_jsonb(p) order by id)=current_setting('teste.pagamentos')::jsonb from public.pagamentos p);
  assert (select jsonb_agg(to_jsonb(x) order by id)=current_setting('teste.contratos')::jsonb from public.vitrines_lojas x);
  assert (select jsonb_agg(to_jsonb(a) order by id)=current_setting('teste.cupons')::jsonb from public.voucher_atribuicoes a);
  select * into strict v from public.vitrines_lojas where dono_id='user_loja914';
  meia_noite:=current_setting('teste.hoje')::date::timestamp at time zone 'America/Fortaleza';
  assert (public.plano_efetivo_em(v,meia_noite-interval '1 microsecond')).codigo='loja_gratis';
  assert (public.plano_efetivo_em(v,meia_noite)).codigo='full';
  assert (public.plano_efetivo_em(v,meia_noite+interval '2160 hours'-interval '1 microsecond')).codigo='full';
  assert (public.plano_efetivo_em(v,meia_noite+interval '2160 hours')).codigo='loja_gratis';
  v.status:='suspensa';
  assert (public.gratuidade_da_loja(v,now())).id is null;
  assert exists(select 1 from public.logs_atividade where tabela='campanhas_gratuidade' and usuario_id='user_master914');
  perform public.mensagens_avisar_planos();
  assert not exists(select 1 from public.notificacoes where usuario_id='user_teste914' and tipo='plano_vencendo');
  assert exists(select 1 from public.notificacoes where usuario_id='user_paga914' and tipo='plano_vencendo');
end $$;

-- Crédito mensal não carrega uso do mês passado quando a loja não tem contrato pago.
insert into public.aki_imagens(id,usuario_id,tipo,gratuito,estado,url,criada_em)
select gen_random_uuid(),'user_loja914','banner',false,'pronta','https://fixture.invalid/imagem914-'||n,
       public.robo_inicio('mes')-make_interval(days=>n)
  from generate_series(1,4) n;
do $$ begin
  assert (select restantes=20 and not gratuito from public.aki_creditos_imagem('user_loja914'));
end $$;

-- A campanha não é um limite menor que uma condição previamente contratada.
savepoint coexistencia;
update public.planos set limite_anuncios=null,vitrine_secoes_max=null,vitrine_fixados_max=30
  where codigo='slim';
update public.planos set limite_anuncios=30,propostas_radar_mes=5 where codigo='full';
do $$ declare p public.planos; begin
  select (public.plano_efetivo(v)).* into strict p from public.vitrines_lojas v where v.dono_id='user_paga914';
  assert p.codigo='full' and p.limite_anuncios is null and p.propostas_radar_mes is null;
  assert p.vitrine_secoes_max is null and p.vitrine_fixados_max=30;
end $$;
update public.destaque_creditos_plano set quantidade_mes=8 where plano_codigo='slim' and tipo='subir';
update public.configuracoes set valor=valor||'{"full":1}' where chave='vitrine_ia.melhorias_mes';
update public.configuracoes set valor='1' where chave='robo.lojista_creditos_full';
do $$ declare v public.vitrines_lojas; begin
  select * into strict v from public.vitrines_lojas where dono_id='user_paga914';
  assert (select restantes=3 from public.aki_creditos_imagem(v.dono_id));
  assert (public.melhoria_ia_cota(v)->>'limite')::int=20;
  assert public.destaque_creditos_restantes(v.id,'subir')=8;
end $$;
rollback to savepoint coexistencia;

-- O cron do dia seguinte não deve reenviar o vencimento de um teste já coberto.
savepoint ontem;
update public.campanhas_gratuidade set inicio=current_setting('teste.hoje')::date-89,
  fim=current_setting('teste.hoje')::date-1;
update public.vitrines_lojas set teste_expira_em=now()-interval '1 day' where dono_id='user_teste914';
do $$ begin
  perform public.mensagens_avisar_planos();
  assert not exists(select 1 from public.notificacoes where usuario_id='user_teste914' and tipo='plano_vencido');
end $$;
rollback to savepoint ontem;

-- Enquanto o benefício vale, o limite de dez anúncios da base não pode pausar nada.
update public.configuracoes set valor='"https://abc.supabase.co"' where chave='fotos.origem' and microrregiao_id is null;
update public.configuracoes set valor='1' where chave='anuncio.fotos_minimo' and microrregiao_id is null;
with itens as (select gen_random_uuid() as id,n from generate_series(1,13) n)
insert into public.anuncios(id,vitrine_id,categoria_id,titulo,descricao,cidade,preco_centavos,atributos,status,fotos,pago_ate)
select i.id,v.id,c.id,'Item de teste '||i.n,'Produto fictício para verificar limites.','Corrente',10000,
       '{"estado":"usado"}','ativo',array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_loja914/'||i.id||'/1.webp'],
       case when i.n=13 then now()+interval '10 days' end
from itens i cross join public.vitrines_lojas v cross join public.categorias c
where v.dono_id='user_loja914' and c.slug='sofas-e-poltronas';
select public.aplicar_limite_loja_gratis();
do $$ begin
  assert (select count(*)=13 from public.anuncios a join public.vitrines_lojas v on v.id=a.vitrine_id
    where v.dono_id='user_loja914' and a.status='ativo');
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','user_master914',true);
select public.configurar_gratuidade(current_setting('teste.regiao')::uuid,current_setting('teste.hoje')::date,
  current_setting('teste.hoje')::date+89,false,'full');
do $$ begin assert (select count(*)=1 from public.campanhas_gratuidade where not ativa and fim-inicio=89); end $$;
select set_config('request.jwt.claim.sub','user_loja914',true);
do $$ begin
  assert not exists(select 1 from public.campanhas_gratuidade);
  assert not exists(select 1 from public.minha_gratuidade());
  assert exists(select 1 from public.opcoes_assinatura());
  assert public.cobranca_pode_seguir(current_setting('teste.pedido')::uuid) is null;
end $$;
reset role;
select public.aplicar_limite_loja_gratis();
do $$ begin
  assert (select count(*)=10 from public.anuncios a join public.vitrines_lojas v on v.id=a.vitrine_id
    where v.dono_id='user_loja914' and a.status='ativo' and a.pago_ate is null);
  assert (select count(*)=1 from public.anuncios a join public.vitrines_lojas v on v.id=a.vitrine_id
    where v.dono_id='user_loja914' and a.status='ativo' and a.pago_ate>now());
  assert (select (public.plano_efetivo(v)).codigo='promocional' from public.vitrines_lojas v where dono_id='user_cupom914');
  assert (select (public.plano_efetivo(v)).codigo='slim' from public.vitrines_lojas v where dono_id='user_paga914');
  assert (select (public.plano_efetivo(v)).codigo='teste' from public.vitrines_lojas v where dono_id='user_teste914');
  assert (select (public.plano_efetivo(v)).codigo='loja_gratis' from public.vitrines_lojas v where dono_id='user_loja914');
end $$;
rollback;
