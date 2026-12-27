\set ON_ERROR_STOP on
-- Textos legais (migração 20261227080000): publicar e marcar o selo recusam pendência de texto;
-- a confirmação do aviso de WhatsApp grava a versão do texto e a fila copia essa versão.
-- Só dados sintéticos (prefixo 922), tudo em transação que termina em rollback.
begin;
select set_config('olaki.sistema','1',true);
insert into public.perfis(id,nome,cidade,microrregiao_id,e_admin,whatsapp,whatsapp_verificado_em,whatsapp_origem)
select 'user_'||chave||'922', 'Conta '||chave, 'Corrente', r.id, chave='adm', '55899998922'||case chave when 'adm' then '01' else '02' end,
       now(), 'evolution'
from unnest(array['adm','pes']) chave
join public.microrregioes r on r.slug='corrente-pi';
update public.configuracoes set valor = 'true'::jsonb where chave = 'radar.whatsapp_ativo' and microrregiao_id is null;
-- O piloto do Radar volta ao modo comum só dentro desta transação, para o teste não depender do que rodou antes.
update public.radar_piloto_controle set modo='legado', rodada_id=null, microrregiao_id=null, inicio_em=null, fim_em=null, piso_fila_em=null;

-- [1] publicar com pendência no texto, no título ou no resumo: erro 22023, nenhuma versão nova
select set_config('request.jwt.claim.sub','user_adm922',true);
do $$
declare antes int := (select count(*) from public.documentos_legais where tipo='termos');
        texto_bom text := repeat('Texto de teste sem pendência, com frase completa para passar do mínimo. ', 3);
begin
  begin
    perform public.publicar_documento_legal('termos','Termos de teste 922', texto_bom || ' Seção 13: [a preencher: razão social].');
    raise exception 'FALHOU [1a]: publicou texto com [a preencher';
  exception when sqlstate '22023' then
    assert sqlerrm = 'Complete os trechos pendentes antes de publicar o documento.', 'mensagem errada: '||sqlerrm;
  end;
  begin
    perform public.publicar_documento_legal('termos','Termos [preencher] 922', texto_bom);
    raise exception 'FALHOU [1b]: publicou título com [preencher';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform public.publicar_documento_legal('termos','Termos de teste 922', texto_bom || ' Mudou: [a   definir].', '[INSERIR] o que mudou');
    raise exception 'FALHOU [1c]: publicou com pendência no texto e resumo';
  exception when sqlstate '22023' then null;
  end;
  assert (select count(*) from public.documentos_legais where tipo='termos') = antes, 'criou versão mesmo com pendência';
end $$;

-- [2] publicar texto limpo: cria a versão seguinte e ela fica no ar (sem pendência)
do $$
declare antes int := (select max(versao) from public.documentos_legais where tipo='termos');
        nova public.documentos_legais;
begin
  nova := public.publicar_documento_legal('termos','Termos de teste 922',
    repeat('Texto de teste sem pendência, com frase completa para passar do mínimo. ', 3), 'Teste 922: nada de real.');
  assert nova.versao = antes + 1 and nova.ativo, 'versão nova não foi criada certa';
  assert not public.texto_tem_pendencia(nova.conteudo);
end $$;

-- [3] o selo não marca "revisado" em versão com pendência (versão criada aqui, sem depender do seed)
-- e desmarcar sempre pode; marcar em versão limpa funciona
do $$
declare versao_limpa uuid := (select id from public.documentos_legais where tipo='termos' and ativo);
        versao_suja uuid;
begin
  insert into public.documentos_legais (tipo, versao, titulo, conteudo, resumo_mudancas, revisado_advogado, ativo)
  values ('termos', (select max(versao) + 1 from public.documentos_legais where tipo='termos'), 'Termos com pendência 922',
          repeat('Texto de teste com pendência [a preencher: razão social]. ', 3), null, false, false)
  returning id into versao_suja;
  assert public.texto_tem_pendencia((select conteudo from public.documentos_legais where id=versao_suja)), 'versão de teste deveria ter pendência';
  begin
    perform public.marcar_documento_revisado(versao_suja, true);
    raise exception 'FALHOU [3a]: marcou revisado com pendência';
  exception when sqlstate '22023' then null;
  end;
  assert public.marcar_documento_revisado(versao_suja, false) = false, 'desmarcar deveria funcionar';
  assert public.marcar_documento_revisado(versao_limpa, true) = true, 'marcar versão limpa deveria funcionar';
  assert (select revisado_advogado from public.documentos_legais where id=versao_limpa), 'selo não gravou';
end $$;

-- [4] consulta do detector: pega o marcador, não pega palavra parecida
do $$ begin
  assert public.texto_tem_pendencia('x [a preencher] y');
  assert public.texto_tem_pendencia('[  PREENCHER ]');
  assert public.texto_tem_pendencia('[A DEFINIR]');
  assert not public.texto_tem_pendencia('[aprender]');
  assert not public.texto_tem_pendencia('[preencherá');
  assert not public.texto_tem_pendencia(null);
end $$;

-- [5] confirmar o aviso grava a versão do texto (rótulo vindo do painel) e o consentimento
select set_config('request.jwt.claim.sub','user_pes922',true);
do $$ begin
  assert public.radar_salvar_preferencia(array['pedido_novo'], true, true), 'ligar não funcionou';
  assert (select texto_versao = 'avisos-whatsapp-v1' and consentido_em is not null
            from public.preferencias_avisos where usuario_id='user_pes922' and tipo='pedido_novo' and canal='whatsapp'),
    'confirmar não gravou a versão';
end $$;

-- [6] desligar e religar sem confirmar mantém a versão que a pessoa confirmou
do $$ begin
  assert public.radar_salvar_preferencia(array['pedido_novo'], false, false) = false;
  assert public.radar_salvar_preferencia(array['pedido_novo'], true, false), 'religar não funcionou';
  assert (select texto_versao = 'avisos-whatsapp-v1' and consentido_em is not null
            from public.preferencias_avisos where usuario_id='user_pes922' and tipo='pedido_novo' and canal='whatsapp'),
    'religar sem confirmar perdeu a versão';
end $$;

-- [7] a fila de envio copia a versão do consentimento
do $$
declare ok boolean;
begin
  ok := public.radar_enfileirar_whatsapp('user_pes922',
          (select microrregiao_id from public.perfis where id='user_pes922'),
          'pedido_novo', clock_timestamp(), 'Aviso de teste 922', '/vitrine/922',
          'radar_pedido_novo:922-a');
  assert ok, 'não enfileirou';
  assert (select texto_versao = 'avisos-whatsapp-v1' from public.whatsapp_fila where chave='radar_pedido_novo:922-a'),
    'fila não copiou a versão';
end $$;

-- [8] sem consentimento gravado (linha antiga, texto_versao nulo) a fila fica com nulo e nada quebra
update public.preferencias_avisos set texto_versao = null where usuario_id='user_pes922';
do $$ begin
  assert public.radar_enfileirar_whatsapp('user_pes922',
          (select microrregiao_id from public.perfis where id='user_pes922'),
          'pedido_novo', clock_timestamp(), 'Aviso de teste 922 dois', '/vitrine/922',
          'radar_pedido_novo:922-b');
  assert (select texto_versao is null from public.whatsapp_fila where chave='radar_pedido_novo:922-b');
end $$;

-- [9] sem o rótulo no painel, confirmar recusa (falha fechada): não grava consentimento sem versão
update public.configuracoes set valor = '""'::jsonb where chave = 'radar.whatsapp_texto_versao' and microrregiao_id is null;
do $$ begin
  begin
    perform public.radar_salvar_preferencia(array['proposta_nova'], true, true);
    raise exception 'FALHOU [9]: confirmou sem a versão do texto';
  exception when sqlstate '55000' then
    assert sqlerrm = 'Falta a versão do texto do aviso no painel. Avise a equipe.', 'mensagem errada: '||sqlerrm;
  end;
  assert not exists (select 1 from public.preferencias_avisos where usuario_id='user_pes922' and tipo='proposta_nova'),
    'gravou consentimento sem versão';
end $$;

rollback;
