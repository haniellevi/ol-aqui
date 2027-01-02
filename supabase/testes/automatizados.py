#!/usr/bin/env python3
"""Banco sem portas, volume persistente ou acesso à rede. Nunca usa credenciais externas."""
from pathlib import Path
import re
import subprocess, time, uuid, sys
from concurrent.futures import ThreadPoolExecutor
from radar_piloto_concorrencia import verificar_radar_piloto
from item22_retirada_concorrencia import verificar_retirada_concorrente
from autosservico_concorrencia import verificar_autosservico
from item26_compliance_concorrencia import verificar_compliance_concorrente
from premiado_concorrencia import PRE_INDICACAO, verificar_indicacao, verificar_lembrete, verificar_ligar, verificar_premiado, verificar_sorteio, verificar_trava
root = Path(__file__).resolve().parents[2]
container = 'olaki-test-' + uuid.uuid4().hex[:10]
def run(*args, **kwargs):
    return subprocess.run(args, text=True, capture_output=True, **kwargs)
def sql(body):
    return run('docker','exec','-i',container,'psql','-X','-q','-U','postgres','-d','olaki','-v','ON_ERROR_STOP=1',input=body)
def checked(result):
    if result.returncode:
        raise RuntimeError(result.stderr + result.stdout)
try:
    checked(run('docker','run','-d','--rm','--name',container,'--network','none','--tmpfs','/var/lib/postgresql/data:rw','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17-alpine'))
    for _ in range(60):
        # O servidor temporário do entrypoint só aceita socket e reinicia antes do definitivo.
        if run('docker','exec',container,'pg_isready','-h','127.0.0.1','-U','postgres').returncode == 0: break
        time.sleep(.25)
    else:
        raise RuntimeError('PostgreSQL isolado não ficou pronto em 15 segundos')
    init = (root/'supabase/testes/00_simula_supabase.sql').read_text()
    checked(run('docker','exec','-i',container,'psql','-X','-q','-U','postgres','-v','ON_ERROR_STOP=1',input=init))
    for p in sorted((root/'supabase/migrations').glob('*.sql')):
        # Ensaiar atualização: contrato legado antes de sua desativação intencional.
        if p.name == '20261203035000_medicao_consentida.sql' and not any(x in sys.argv for x in ['--item31','--item34']): continue
        if p.name == '20261203035200_admin_lancamento.sql' and not any(x in sys.argv for x in ['--item31','--item34']): continue
        if p.name == '20261203035400_medicao_retencao.sql' and not any(x in sys.argv for x in ['--item31','--item34']): continue
        if p.name == '20261203034000_compliance_revisao_manual.sql':
            checked(sql((root/'supabase/testes/902_compliance_preflight.sql').read_text()))
        if p.name == '20261203031000_autosservico_vitrines.sql':
            checked(sql((root/'supabase/testes/901_autosservico_recuperacao.sql').read_text()))
        if p.name == '20261202120000_voucher_lancamento.sql':
            checked(sql("update public.modelos_mensagem set texto='Mensagem personalizada de teste.' where chave='plano_vencendo' and canal='whatsapp';"))
        if p.name == '20261202130000_cupons_promocionais.sql':
            checked(sql("""begin;
              insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
              select 'user_reserva890',id,'Reserva anterior','Corrente','5589999990898',now()
              from public.microrregioes where slug='corrente-pi';
              insert into public.vitrines_lojas(dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo)
              select id,microrregiao_id,'loja-reserva-890',nome,cidade,whatsapp,'loja'
              from public.perfis where id='user_reserva890';
              insert into public.voucher_campanhas(codigo,valido_ate) values('RESERVA890',now()+interval '1 day');
              insert into public.pagamentos(vitrine_id,microrregiao_id,tipo,plano_codigo,valor_centavos,status,meses,asaas_cobranca_id)
              select id,microrregiao_id,'assinatura','slim',2990,'pendente',1,'pay_reserva890'
              from public.vitrines_lojas where dono_id='user_reserva890';
              set local role authenticated;
              set local request.jwt.claim.sub='user_reserva890';
              do $$ begin
                assert public.resgatar_voucher('RESERVA890') is null;
              end $$;
              reset role;
              update public.voucher_campanhas set ativo=false, valido_ate=now()-interval '1 day' where codigo='RESERVA890';
              commit;"""))
        if p.name == '20261203010000_radar_fechar_ciclo_whatsapp.sql':
            checked(sql("""begin;
              insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
              select 'user_pre898',id,'Desligado antes','Corrente','5589998980898',now()
              from public.microrregioes where slug='corrente-pi';
              insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
              select 'user_pre898ant',id,'Antigo ativo antes','Corrente','5589998980899',now()
              from public.microrregioes where slug='corrente-pi';
              insert into public.preferencias_avisos(usuario_id,tipo,canal,ligado) values
                ('user_pre898','pedido_novo','whatsapp',false),
                ('user_pre898ant','pedido_novo','whatsapp',true);
              commit;"""))
        if p.name == '20270102030000_premiado_indicacao.sql':
            checked(sql(PRE_INDICACAO))
        ultima = {'20270102010000_premiado_base.sql':'vitrines_lojas', '20270102020000_premiado_acoes.sql':'falhas_sistema', '20270102030000_premiado_indicacao.sql':'favoritos', '20270102040000_premiado_regulamento_ajuda.sql':'documentos_legais', '20270102050000_premiado_sorteio.sql':'premiado_edicoes', '20270102060000_premiado_avisos.sql':'notificacoes'}.get(p.name)
        if ultima:
            # Como no editor SQL do Supabase: o arquivo inteiro numa consulta só, sem begin nem commit.
            def colar(texto): return run('docker','exec',container,'psql','-X','-q','-U','postgres','-d','olaki','-v','ON_ERROR_STOP=1','-c',texto)
            verificar_trava(sql, colar, p.read_text(), ultima)
            checked(colar(p.read_text()))
            continue
        checked(sql('begin;\n'+p.read_text()+'\ncommit;'))
        if p.name == '20261203031000_autosservico_vitrines.sql':
            checked(sql("""do $$ begin
              assert (select dono_id is null and dono_retido_id='user_pre901' and purgada_em is not null
                from vitrines_lojas where slug like 'encerrada-%' and dono_retido_id='user_pre901'), 'recuperação antiga';
              assert (select dono_id='user_pre902' and purgada_em is null from vitrines_lojas where dono_id='user_pre902'), 'suspensão verdadeira preservada';
              assert (select dono_id='user_pre903' and purgada_em is null from vitrines_lojas where dono_id='user_pre903'), 'ativa preservada';
            end $$;
            delete from pagamentos where asaas_cobranca_id='pay_pre901';
            delete from vitrines_lojas where dono_id in ('user_pre902','user_pre903') or dono_retido_id='user_pre901';
            delete from perfis where id in ('user_pre901','user_pre902','user_pre903');"""))
        if p.name == '20261203010000_radar_fechar_ciclo_whatsapp.sql':
            checked(sql("""do $$ begin
              assert not exists (select 1 from public.preferencias_avisos
                where usuario_id in ('user_pre898','user_pre898ant') and canal='whatsapp' and tipo in ('proposta_nova','proposta_escolhida')),
                'migração não deve criar linhas de proposta_nova/proposta_escolhida sem opt-in';
              assert (select ligado from public.preferencias_avisos where usuario_id='user_pre898ant' and tipo='pedido_novo' and canal='whatsapp'),
                'conta antiga com pedido_novo=true deve preservar consentimento existente';
            end $$;
            delete from public.perfis where id in ('user_pre898','user_pre898ant');"""))
    checked(sql((root/'supabase/testes/912_kit_catalogo.sql').read_text()))
    print('PASS: kit catálogo, oferta, busca e isolamento público', flush=True)
    if '--item34' in sys.argv:
        checked(sql((root/'supabase/testes/910_medicao_consentida.sql').read_text()))
        checked(sql((root/'supabase/testes/911_admin_lancamento.sql').read_text()))
        checked(sql((root/'supabase/testes/913_medicao_retencao.sql').read_text()))
        print('PASS: Admin lançamento, acesso, períodos, coortes e supressão', flush=True)
        sys.exit(0)
    if '--item31' in sys.argv:
        checked(sql((root/'supabase/testes/910_medicao_consentida.sql').read_text()))
        print('PASS: medição consentida, contagem, repetição, allowlist e privilégios', flush=True)
        sys.exit(0)
    checked(sql("""do $$ begin
      assert to_regprocedure('public.voucher_atribuir_nova_loja()') is null,
        'função histórica de voucher não pode voltar';
      assert not exists(select 1 from pg_trigger where tgname='voucher_nova_loja' and not tgisinternal),
        'gatilho histórico de voucher não pode voltar';
      assert (select texto='Mensagem personalizada de teste.' and texto_padrao like '%plano gratuito%' from public.modelos_mensagem where chave='plano_vencendo' and canal='whatsapp'), 'padrão ou personalização alterados incorretamente';
      assert (select texto=texto_padrao and texto like '%plano gratuito%' from public.modelos_mensagem where chave='plano_vencendo' and canal='notificacao'), 'texto padrão não foi atualizado';
    end $$;"""))
    checked(sql("update public.modelos_mensagem set texto=texto_padrao where chave='plano_vencendo' and canal='whatsapp';"))
    checked(sql((root/'supabase/testes/891_convite_envio.sql').read_text()))
    checked(sql((root/'supabase/testes/896_cupom_beneficios.sql').read_text()))
    checked(sql((root/'supabase/testes/897_cupom_matriz_paga.sql').read_text()))
    checked(sql((root/'supabase/testes/895_cupons_promocionais.sql').read_text()))
    checked(sql((root/'supabase/testes/890_voucher_lancamento.sql').read_text()))
    checked(sql((root/'supabase/testes/914_gratuidade_regional.sql').read_text()))
    print("PASS: gratuidade regional, Radar, emissão, encerramento e limites", flush=True)

    checked(sql((root/"supabase/testes/899_item22_retirar_proposta.sql").read_text()))
    print("PASS: retirada de proposta Item 22", flush=True)
    verificar_retirada_concorrente(container, sql, checked, (root/"supabase/testes/899_item22_retirar_proposta.sql").read_text())
    print("PASS: escolha e retirada serializadas nas duas ordens", flush=True)
    checked(sql((root/"supabase/testes/902_compliance_revisao_manual.sql").read_text()))
    print("PASS: revisão manual Compliance Item 26", flush=True)
    if '--item26' in sys.argv:
        verificar_compliance_concorrente(container, sql, checked, (root/"supabase/testes/902_compliance_revisao_manual.sql").read_text())
        print("PASS: liberação/limpeza concorrentes, retry e rollback Item 26", flush=True)
        raise SystemExit(0)
    if '--item22' in sys.argv:
        raise SystemExit(0)
    radar_fechado = (root/'supabase/testes/899_radar_piloto_fechado.sql').read_text()
    checked(sql(radar_fechado))
    checked(sql((root/"supabase/testes/899_radar_revisao.sql").read_text()))
    checked(sql((root/'supabase/testes/898_radar_ciclo_whatsapp.sql').read_text()))
    print('PASS: ciclo WhatsApp do Radar (proposta_nova, proposta_escolhida, fechar_pedido_radar, janela, SAIR/VOLTAR e permissões)', flush=True)
    checked(sql("""delete from public.pagamentos where asaas_cobranca_id='pay_reserva890';
      delete from public.voucher_atribuicoes where dono_id='user_reserva890';
      delete from public.voucher_campanhas where codigo='RESERVA890';
      delete from public.perfis where id='user_reserva890';"""))
    checked(sql((root/'supabase/testes/880_loja_ia_rascunhos.sql').read_text()))
    checked(sql("""insert into perfis(id,microrregiao_id,nome,cidade)
      select 'user_ia880conc',id,'IA concorrente','Corrente' from microrregioes where slug='corrente-pi';
      insert into loja_ia_convites(usuario_id) values ('user_ia880conc');"""))
    def abrir_ia(_):
        return sql("begin; set local role authenticated; set local request.jwt.claim.sub='user_ia880conc'; select loja_ia_abrir_coleta()->>'id'; select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=2) as pool:
        aberturas=list(pool.map(abrir_ia,range(2)))
    for resultado in aberturas: checked(resultado)
    ids=[re.search(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', resultado.stdout).group(0) for resultado in aberturas]
    assert ids[0] == ids[1], ids
    checked(sql("do $$ begin assert (select count(*)=1 from loja_ia_rascunhos where dono_id='user_ia880conc'), 'aberturas duplicadas'; end $$;"))
    print('PASS: duas aberturas simultâneas retornam o mesmo rascunho', flush=True)
    checked(sql((root/'supabase/testes/881_loja_ia_processamento.sql').read_text()))
    checked(sql((root/'supabase/testes/882_loja_ia_whatsapp.sql').read_text()))
    checked(sql((root/'supabase/testes/883_loja_ia_imagens.sql').read_text()))
    checked(sql((root/'supabase/testes/884_loja_ia_publicacao.sql').read_text()))
    checked(sql((root/'supabase/testes/885_loja_ia_modelo_capa.sql').read_text()))
    checked(sql((root/'supabase/testes/886_loja_ia_capa_vitrine.sql').read_text()))
    checked(sql((root/'supabase/testes/887_loja_ia_logo_whatsapp.sql').read_text()))
    checked(sql("""insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select 'user_ia884conc',id,'IA concorrente','Corrente','5589999040884',now() from microrregioes where slug='corrente-pi';
      insert into loja_ia_convites(usuario_id) values ('user_ia884conc');
      insert into loja_ia_rascunhos(dono_id,estado) values ('user_ia884conc','pronto');"""))
    rascunho_concorrente = sql("select id from loja_ia_rascunhos where dono_id='user_ia884conc';")
    checked(rascunho_concorrente)
    id_concorrente = re.search(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', rascunho_concorrente.stdout).group(0)
    def publicar_ia(valor):
        return sql(f"""begin; set local role authenticated;
          set local request.jwt.claim.sub='user_ia884conc';
          select (public.loja_ia_publicar('{id_concorrente}',0,
            '{{"nome":"Loja teste concorrente {valor}","cidade":"Corrente","slug":"loja-teste-ia-{valor}","whatsapp":"5589999040884"}}','{{}}')).vitrine_id;
          select pg_sleep(0.15);
          commit;""")
    with ThreadPoolExecutor(max_workers=2) as pool:
        publicacoes=list(pool.map(publicar_ia,['a','b']))
    for resultado in publicacoes: checked(resultado)
    vitrines=[re.search(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', resultado.stdout).group(0) for resultado in publicacoes]
    assert vitrines[0] == vitrines[1], vitrines
    checked(sql("do $$ begin assert (select count(*)=1 from vitrines_lojas where dono_id='user_ia884conc'), 'publicações duplicadas'; end $$;"))
    print('PASS: piloto de loja com IA, fila e edição, WhatsApp, imagens privadas, publicação e capa', flush=True)
    checked(sql((root/'supabase/testes/880_meu_marketing.sql').read_text()))
    print('PASS: Meu Marketing: permissões, ranking público, 30 dias, demanda regional por nicho, buscas antigas, caracteres literais e privacidade', flush=True)
    marca_documentos = (root/'supabase/migrations/20261110234147_marca_documentos_atuais.sql').read_text()
    checked(sql((root/'supabase/testes/440_marca_documentos_atuais.sql').read_text().replace('-- REAPLICAR_DOCUMENTOS', marca_documentos + marca_documentos)))
    print('PASS: marca nos documentos ativos e idempotência, versões antigas preservadas', flush=True)
    migracao_marca = (root/'supabase/migrations/20261110190000_marca_mercado_da_regiao.sql').read_text()
    teste_marca = (root/'supabase/testes/430_marca_mercado_da_regiao.sql').read_text()
    checked(sql(teste_marca.replace('-- APLICAR_MIGRACAO_MARCA', migracao_marca)))
    print('PASS: marca atualizada duas vezes, com personalizações, documentos, aceites e convites preservados', flush=True)
    checked(sql((root/'supabase/testes/420_gerentes_loja.sql').read_text()))
    print('PASS: convites e edição de gerentes isolados por loja, com expiração e revogação', flush=True)
    checked(sql((root/'supabase/testes/430_admin_arquivo_lojas.sql').read_text()))
    print('PASS: arquivamento e restauração de lojas, permissões, histórico e pagamentos por ambiente', flush=True)
    checked(sql((root/'supabase/testes/430_gestao_usuarios_lojas.sql').read_text()))
    print('PASS: gestão de usuários e lojas, permissões e exclusão', flush=True)
    checked(sql((root/'supabase/testes/450_aki_lojistas.sql').read_text()))
    print('PASS: cadastro assistido, créditos, falhas, renovação, isolamento e banner gratuito do Aki', flush=True)
    checked(sql((root/'supabase/testes/450_lixeira_contas_lojas.sql').read_text()))
    checked(sql((root/'supabase/testes/901_autosservico_vitrines.sql').read_text()))
    verificar_autosservico(sql, checked)
    print('PASS: autosserviço e titular liberado após retenção', flush=True)
    print('PASS: lixeira de 30 dias para conta e loja, cancelamento, suspensão em cascata e limpeza com provas preservadas', flush=True)
    checked(sql((root/'supabase/testes/460_vitrine_ia_base.sql').read_text()))
    print('PASS: vitrine com IA, base: nicho da loja, buscas somadas, categoria sugerida e chave desligada', flush=True)
    checked(sql((root/'supabase/testes/470_favoritos_radar.sql').read_text()))
    print('PASS: lembrete de favoritos no sino: chave, um por dia, fora do ar primeiro, preferência e privacidade', flush=True)
    checked(sql((root/'supabase/testes/480_categorizacao_ia.sql').read_text()))
    print('PASS: categorias com IA: lote, sugestão confiante, falha volta à fila, limites, nicho e decisão do dono', flush=True)
    checked(sql((root/'supabase/testes/490_painel_loja.sql').read_text()))
    print('PASS: painel da loja: eventos, números, dicas por regra e resumo semanal', flush=True)
    checked(sql((root/'supabase/testes/500_melhoria_ia.sql').read_text()))
    print('PASS: melhoria com IA: cota por plano, texto seguro, dicas de foto e decisão do dono', flush=True)
    checked(sql((root/'supabase/testes/510_categorias_3_niveis.sql').read_text()))
    print('PASS: categorias em 3 níveis: travas, caminho, busca, Radar, nicho e sugestão da troca', flush=True)
    checked(sql((root/'supabase/testes/520_categorias_sugeridas.sql').read_text()))
    print('PASS: categorias sugeridas: normalização, grupo, parecidas, aprovar, juntar, recusar e aviso', flush=True)
    checked(sql((root/'supabase/testes/530_slug_anuncios.sql').read_text()))
    print('PASS: link curto do anúncio: endereço fixo, formato, resolvedor, busca, backfill e redirecionamento', flush=True)
    checked(sql((root/'supabase/testes/540_metricas_anuncios.sql').read_text()))
    print('PASS: métricas do produto: números diários, termos normalizados, aparições, favoritar, tempo até sair e permissões', flush=True)
    checked(sql((root/'supabase/testes/550_super_admin_historico.sql').read_text()))
    print('PASS: super admin só pelo banco, histórico do dono, lixeira e apagar de vez pela equipe', flush=True)
    checked(sql((root/'supabase/testes/560_ajudantes_anuncios.sql').read_text()))
    print('PASS: ajudante da loja cuida dos anúncios; estranho, revogado e sem WhatsApp não mexem', flush=True)
    checked(sql((root/'supabase/testes/570_super_admin_edita_anuncio.sql').read_text()))
    print('PASS: super admin edita anúncio dos outros só com motivo, prazo de 2 horas e um aviso ao dono', flush=True)
    checked(sql((root/'supabase/testes/580_ajudantes_loja.sql').read_text()))
    print('PASS: ajudante cuida da Minha loja sem mudar nome, WhatsApp nem plano; estranho não mexe', flush=True)
    checked(sql((root/'supabase/testes/590_montar_e_transferir_loja.sql').read_text()))
    print('PASS: super admin monta loja escondida e o dono recebe pelo convite; fotos mudam de pasta e prontos vão ao ar', flush=True)
    checked(sql((root/'supabase/testes/600_radar_quem_atende.sql').read_text()))
    print('PASS: Radar só atende loja verificada e paga (ou cortesia da equipe); aviso na hora só no Full', flush=True)
    checked(sql((root/'supabase/testes/610_radar_area_visibilidade.sql').read_text()))
    print('PASS: pedido do Radar com várias cidades, visibilidade só lojas ou todos, área da loja e até 5 lojas', flush=True)
    checked(sql((root/'supabase/testes/620_radar_aviso_full.sql').read_text()))
    print('PASS: aviso de pedido novo só para Full verificada e cortesia, dentro da área e do nicho', flush=True)
    checked(sql((root/'supabase/testes/630_radar_prazo.sql').read_text()))
    print('PASS: pedido do Radar avisa 2 dias antes de vencer e o comprador estende com Ainda preciso até 2 vezes', flush=True)
    checked(sql((root/'supabase/testes/640_radar_resolver_indicar.sql').read_text()))
    print('PASS: Radar pergunta com quem resolveu, guarda a nota 👍/👎 e aceita indicação de anúncio (Eu sei onde tem)', flush=True)
    checked(sql((root/'supabase/testes/650_radar_ajustes_finais.sql').read_text()))
    print('PASS: Radar devolve pode_propor, loja de fora da área indica, loja ativa nas indicações, aviso com a região e contas internas fechadas', flush=True)
    checked(sql((root/'supabase/testes/600_acertos_categoria_ia.sql').read_text()))
    print('PASS: acertos da IA de categorias: guarda sugestão e escolha, só quem cuida grava, só admin lê, período e erros', flush=True)
    checked(sql((root/'supabase/testes/610_preco_antes.sql').read_text()))
    print('PASS: preço antes e UF no card: só quem cuida grava, visitante lê o que está no ar, rascunho fica privado', flush=True)
    checked(sql((root/'supabase/testes/700_verificacao_reabertura.sql').read_text()))
    print('PASS: selo da loja só cai com CNPJ, endereço, cidade ou WhatsApp; nome e Instagram deixam aviso para a equipe', flush=True)
    checked(sql((root/'supabase/testes/710_verificacao_loja_nucleo.sql').read_text()))
    print('PASS: núcleo da verificação da loja: envio com limite e arquivos privados, decisão única, situação da loja e permissões', flush=True)
    checked(sql((root/'supabase/testes/720_verificacao_loja_fila.sql').read_text()))
    print('PASS: fila da IA da verificação da loja: reserva com orçamento, decisão final, nova tentativa da Receita, 3ª recusa, cadastro que muda e permissões', flush=True)
    checked(sql((root/'supabase/testes/730_whatsapp_fila.sql').read_text()))
    print('PASS: fila de WhatsApp e avisos da verificação: janela 8h-20h, destinatários da equipe, chaves desligadas, um aviso por transição, lembrete de 24 h e permissões', flush=True)
    checked(sql((root/'supabase/testes/740_verificacao_loja_equipe.sql').read_text()))
    print('PASS: fila da equipe na verificação da loja: só suporte e administrador, arquivos só nos status certos, aprovar/correção/recusar/confirmar/tirar selo, corrida, cadastro que mudou, avisos e limpeza das amostras', flush=True)
    checked(sql((root/'supabase/testes/750_verificacao_loja_reconferir.sql').read_text()))
    print('PASS: reconferência mensal do CNPJ: reserva das lojas vencidas, ativa só atualiza a data, inativa e não encontrada tiram o selo com um aviso da loja e da equipe, nova verificação depois, aprovações gravam a data e permissões', flush=True)
    checked(sql((root/'supabase/testes/760_verificacao_loja_ajustes.sql').read_text()))
    print('PASS: ajustes da revisão final da verificação: reconferência desligada de fábrica, dono não escreve cnpj_conferido_em, revisão manual fecha o pedido aberto sem aviso errado, selo removido fecha a revisão por amostra e pedido parado há mais de 30 minutos vai para a equipe', flush=True)
    checked(sql((root/'supabase/testes/765_verificacao_loja_pessoa_fisica.sql').read_text()))
    print('PASS: loja verificada como pessoa física: WhatsApp, e-mail, nome, 18 anos e documento, sem IA, só a equipe decide, dados apagados em toda saída e em 7 dias, conta excluída e permissões', flush=True)
    checked(sql((root/'supabase/testes/770_cortesia_lancamento.sql').read_text()))
    print('PASS: cortesia de lançamento do Radar: 30 dias só para loja e PF pagas sem selo, uma vez só, aviso ao dono, vale até o prazo, aviso de fim uma vez e permissões', flush=True)
    checked(sql((root/'supabase/testes/780_troca_id_clerk.sql').read_text()))
    print('PASS: troca de ID do Clerk: perfil, loja, anúncio, tabelas sem chave estrangeira, histórico em jsonb, fotos e Storage vão ao ID novo; desfazer com IDs invertidos; só service_role executa; erro no meio não deixa nada pela metade', flush=True)
    checked(sql((root/'supabase/testes/790_conversas_base.sql').read_text()))
    print('PASS: conversas: abrir pelo anúncio, enviar, ler por lado, limites, alerta de golpe, telefone escondido até o cliente mostrar e acesso só de quem participa', flush=True)
    checked(sql((root/'supabase/testes/800_conversas_radar_seguranca.sql').read_text()))
    print('PASS: conversas: proposta do Radar abre a conversa com cartão, bloquear, denunciar já bloqueia, admin só lê denunciada (registrado) e limpeza em 180 dias', flush=True)
    checked(sql((root/'supabase/testes/790_radar_ia.sql').read_text()))
    print('PASS: IA do Radar: chaves desligadas, 20 usos por dia, teto do mês próprio, livro-caixa e aviso de anúncio novo parecido 1 vez por dia', flush=True)
    checked(sql((root/'supabase/testes/810_radar_ja_comprei.sql').read_text()))
    print('PASS: IA do Radar "já comprei": chave própria desligada, só mensagem do cliente com pedido dele aberto, pergunta só para o cliente, "não" vale para sempre naquele pedido e só o servidor lê', flush=True)
    checked(sql((root/'supabase/testes/870_ia_modelos.sql').read_text()))
    print('PASS: modelo de IA por recurso: padrão GPT-6 Luna, troca no painel sem vazar, valor estranho ou chave apagada cai no padrão, reservas gravam o escolhido e só o servidor lê', flush=True)
    checked(sql((root/'supabase/testes/820_fotos_pasta_antiga.sql').read_text()))
    checked(sql((root/'supabase/testes/830_radar_piloto.sql').read_text()))
    checked(sql((root/'supabase/testes/850_ddd_microrregioes.sql').read_text()))
    print('PASS: DDD da região: 67 DDD válidos, inexistentes recusados, Corrente-PI com 89, migração sem trocar DDD preenchido e DDD de cidade (Barreiras-BA, Formosa do Rio Preto-BA = 77)', flush=True)
    print('PASS: Radar piloto: categoria obrigatória, aviso de WhatsApp só com chave e consentimento, SAIR desliga e cancela, fila pula quem saiu, reenvio dentro da janela e Meu plano', flush=True)
    checked(sql((root/'supabase/testes/840_whatsapp_sair_completo.sql').read_text()))
    print('PASS: SAIR completo: conferência antes de cada envio com as regras de quem recebe, SAIR depois do pode, uma resposta por número e dia (fora da janela), texto com Notificações, sem conta não responde e permissões', flush=True)
    checked(sql((root/'supabase/testes/860_radar_categoria_geral.sql').read_text()))
    print('PASS: pedido do Radar em geral vira sugestão de categoria: uma por pedido, sem dado do comprador, juntar e aprovar movem o pedido, recusar não move, pedido de imóvel do Aki não entra e só o super admin decide', flush=True)
    checked(sql((root/'supabase/testes/870_whatsapp_voltar.sql').read_text()))
    print('PASS: VOLTAR pelo WhatsApp: SAIR com texto novo, pergunta uma vez em 7 dias só com o Radar ligado, SIM só com pergunta pendente, mensagem repetida, sino do app desligado, VOLTAR com chave desligada, quem nunca teve o aviso, número sem conta, limite de 3 por dia, respostas fora da janela e permissões', flush=True)
    checked(sql("""
      insert into perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
        select 'user_870conc', id, 'Loja 870 simultânea', 'Corrente', '5589999971001', now() from microrregioes where slug='corrente-pi';
      insert into preferencias_avisos(usuario_id,tipo,canal,ligado,consentido_em,retomar_apos_sair) values ('user_870conc','pedido_novo','whatsapp',false,now(),true);
      insert into whatsapp_respostas(usuario_id,comando) values ('user_870conc','SAIR');
      update configuracoes set valor='true'::jsonb where chave='radar.whatsapp_ativo' and microrregiao_id is null;
    """))
    # Cada chamada tem resumo diferente, para a trava (e não o bloqueio de repetida) é o que segura as simultâneas
    def pergunta_870(i):
        return sql(f"begin; select whatsapp_radar_mensagem_com_contexto('5589999971001',encode(sha256(convert_to('pergunta{i}','UTF8')),'hex')); select pg_sleep(0.2); commit;")
    def volta_870(i):
        return sql(f"begin; select whatsapp_radar_evento('5589999971001','sim',null,encode(sha256(convert_to('sim{i}','UTF8')),'hex'),clock_timestamp(),repeat('f',64)); select pg_sleep(0.2); commit;")
    def voltar_870(i):
        return sql(f"begin; select whatsapp_mensagem_recebida('5589999971001','voltar', encode(sha256(convert_to('voltar{i}','UTF8')),'hex')); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=4) as pool:
        perguntas=list(pool.map(pergunta_870,range(4)))
    for result in perguntas: checked(result)
    checked(sql("do $$ begin assert (select count(*)=1 from whatsapp_respostas where usuario_id='user_870conc' and comando='PERGUNTA_VOLTAR'), 'pergunta duplicada'; end $$;"))
    checked(sql("update whatsapp_fila set estado='enviada', enviada_em=clock_timestamp(), radar_comprovante_pergunta=repeat('f',64) where chave like 'whatsapp_resposta:5589999971001:pergunta:%';"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        voltas=list(pool.map(volta_870,range(4)))
    for result in voltas: checked(result)
    checked(sql("do $$ begin assert (select count(*)=1 from whatsapp_respostas where usuario_id='user_870conc' and comando='VOLTAR'), 'volta duplicada'; assert (select ligado from preferencias_avisos where usuario_id='user_870conc' and tipo='pedido_novo' and canal='whatsapp'), 'aviso não ligou'; assert (select count(*)=1 from whatsapp_fila where chave like 'whatsapp_resposta:5589999971001:voltar%'), 'confirmação de volta duplicada'; end $$;"))
    print('PASS: quatro perguntas simultâneas fazem uma pergunta e quatro SIM simultâneos fazem uma volta, com uma confirmação', flush=True)
    with ThreadPoolExecutor(max_workers=4) as pool:
        voltas_repetidas=list(pool.map(voltar_870,range(4)))
    for result in voltas_repetidas: checked(result)
    checked(sql("do $$ begin assert (select count(*)=1 from whatsapp_respostas where usuario_id='user_870conc' and comando='VOLTAR'), 'volta repetida'; assert (select count(*)=1 from whatsapp_fila where chave like 'whatsapp_resposta:5589999971001:ja_ativo:%'), 'já recebe repetido'; end $$;"))
    checked(sql("update configuracoes set valor='false'::jsonb where chave='radar.whatsapp_ativo' and microrregiao_id is null;"))
    print('PASS: quatro VOLTAR simultâneos com o aviso já ligado mandam uma resposta de já recebe e não registram volta nova', flush=True)
    migracao_voltar_ajustes = (root/'supabase/migrations/20261129020000_whatsapp_voltar_ajustes.sql').read_text()
    checked(sql((root/'supabase/testes/871_whatsapp_voltar_ajustes.sql').read_text().replace('-- REAPLICAR_AJUSTES', migracao_voltar_ajustes)))
    print('PASS: ajustes do VOLTAR: VOLTAR e SIM sempre avaliados e apagam o resumo, repetição só para outra, SAIR apaga o resumo (com e sem o 9), VOLTAR -> SAIR -> VOLTAR confirma duas vezes, limite de 3, limpeza do resumo só do que tem mais de 1 dia, fila na madrugada e permissões; migração reaplicada sem efeito', flush=True)
    print('PASS: fotos na pasta do ID antigo após a troca do Clerk: dono reordena, tira e põe foto nova; foto antiga fora do anúncio, em outro anúncio ou de outra pessoa continua recusada', flush=True)
    checked(sql((root/'supabase/testes/830_leitura_publica_colunas.sql').read_text()))
    print('PASS: leitura pública: visitante só lê colunas das telas públicas, logado sem IP de criação e revisão interna, ID do dono fora do visitante, dona, ajudante, admin e outra pessoa', flush=True)
    checked(sql((root/'supabase/testes/831_config_equipe_merc.sql').read_text()))
    print('PASS: configurações: config_publica só entrega chaves públicas, moderação sem config(), financeiro fora de anúncios e lojas, conversas do Merc só do dono', flush=True)
    checked(sql((root/'supabase/testes/832_campos_do_dono.sql').read_text()))
    print('PASS: campos do dono restaurados pelo banco, nome de loja com filtro de palavras e volta à conferência, recusa da fila deixa anúncio em revisão humana', flush=True)
    checked(sql((root/'supabase/testes/833_permissoes_sobrando.sql').read_text()))
    print('PASS: permissões de tabela sobrando retiradas, perguntas sobre outra conta só do próprio dono ou da equipe ativa, verificação só na pasta da própria pessoa', flush=True)
    migracao_lote = (root/'supabase/migrations/20261126010000_seguranca_lote_banco.sql').read_text()
    checked(sql((root/'supabase/testes/834_recusados_antes_do_lote.sql').read_text().replace('-- LOTE_REAPLICADO', migracao_lote)))
    print('PASS: anúncio recusado antes do lote ganha revisão manual e a republicação vai para análise', flush=True)
    migracao_home = (root/'supabase/migrations/20261117040000_radar_textos.sql').read_text()
    checked(sql("""begin;
      do $$ begin
        assert (select texto = 'Diga o que precisa. As lojas da região te respondem.' and botao = 'Estou procurando…' from home_blocos where chave = 'radar'), 'Texto padrão do Radar incorreto';
      end $$;
      update home_blocos set texto = 'Conte o que procura. As lojas podem enviar propostas, e você escolhe com quem conversar.', botao = 'Pedir no Radar' where chave = 'radar';
    """ + migracao_home + """
      do $$ begin
        assert (select texto = 'Diga o que precisa. As lojas da região te respondem.' and botao = 'Estou procurando…' from home_blocos where chave = 'radar'), 'Migração não trocou o texto antigo';
      end $$;
      update home_blocos set texto = 'Texto personalizado da equipe', botao = 'Botão da equipe' where chave = 'radar';
    """ + migracao_home + migracao_home + """
      do $$ begin
        assert (select texto = 'Texto personalizado da equipe' and botao = 'Botão da equipe' from home_blocos where chave = 'radar'), 'Migração sobrescreveu texto personalizado';
      end $$;
      rollback;
    """))
    print('PASS: texto do Radar atualizado sem sobrescrever personalização do painel', flush=True)
    checked(sql((root/'supabase/testes/150_fluxo_seguro.sql').read_text()))
    print('PASS: criação, repetição, RLS, regiões, proposta, escolha, encerramento e contato', flush=True)
    checked(sql((root/'supabase/testes/160_busca_filtros.sql').read_text()))
    print('PASS: busca combina filtros, ordena, pagina e isola região e status', flush=True)
    checked(sql((root/'supabase/testes/170_anuncio_contato.sql').read_text()))
    print('PASS: anúncio público protege contato, rascunho, vendido e pessoa sem confirmação', flush=True)
    checked(sql((root/'supabase/testes/180_criar_publicar_anuncio.sql').read_text()))
    print('PASS: rascunho, fotos concorrentes, preço, localização, publicação idempotente e contato público', flush=True)
    checked(sql((root/'supabase/testes/185_publicar_buscar_facetas.sql').read_text()))
    print('PASS: Carros e Casas passam de rascunho a anúncio público com filtros e facetas regionais', flush=True)
    checked(sql((root/'supabase/testes/190_meus_anuncios.sql').read_text()))
    print('PASS: lixeira, restauração, fotos, venda, moderação, idempotência e isolamento entre usuários', flush=True)
    checked(sql((root/'supabase/testes/200_radar_pedido_proposta_contato.sql').read_text()))
    print('PASS: Radar completo preserva centavos, valida fotos, entrega avisos e protege contato e prazo', flush=True)
    checked(sql((root/'supabase/testes/210_notificacoes.sql').read_text()))
    print('PASS: notificações isolam contas, canais, leitura, preferências e repetição', flush=True)
    checked(sql((root/'supabase/testes/220_minha_conta.sql').read_text()))
    print('PASS: Minha conta protege identidade, perfil, confirmação e privilégios', flush=True)
    checked(sql((root/'supabase/testes/230_favoritos.sql').read_text()))
    print('PASS: favoritos protegem contas e anúncios privados, mantêm contagem e repetição', flush=True)
    checked(sql((root/'supabase/testes/240_pagina_loja.sql').read_text()))
    print('PASS: vitrine preserva contato permitido, seções, fixados, preços e paginação sem expor prévias privadas', flush=True)
    checked(sql((root/'supabase/testes/250_minha_loja.sql').read_text()))
    print('PASS: Minha loja protege edição e uploads, salva contato, fotos e horários até meia-noite', flush=True)
    checked(sql((root/'supabase/testes/260_meu_plano.sql').read_text()))
    print('PASS: Meu plano protege preço, histórico, reserva e confirmação repetida', flush=True)
    checked(sql((root/'supabase/testes/270_confirmacao_whatsapp.sql').read_text()))
    print('PASS: OTP privado, três erros, prazo, consumo único, reenvio com intervalo e sem cota diária, troca segura e contadores públicos', flush=True)
    checked(sql((root/'supabase/testes/280_moderacao_aluguel.sql').read_text()))
    print('PASS: aluguel e venda publicam sem moderação por preço e preservam filtro de conteúdo', flush=True)
    checked(sql((root/'supabase/testes/290_moderacao_ia.sql').read_text()))
    print('PASS: IA protege revisão, orçamento, fotos, denúncias, contato, congelamento, concorrência e repetição', flush=True)
    checked(sql((root/'supabase/testes/300_privacidade.sql').read_text()))
    print('PASS: exportação lê colunas concedidas e exclusão financeira preserva cobrança sem conteúdo operacional', flush=True)
    checked(sql((root/'supabase/testes/320_atendimento_anuncios.sql').read_text()))
    print('PASS: atendimento isola participantes, notifica, evita repetição e permite retomar a delegação', flush=True)
    resultado_cron=sql((root/'supabase/testes/310_rotinas_piloto.sql').read_text())
    checked(resultado_cron)
    if 'Sem pg_cron' in resultado_cron.stderr:
        print('SKIP: agendamentos310 exigem pg_cron; ramo sem extensão passou', flush=True)
    else:
        print('PASS: agendamentos310 conferidos no catálogo real do pg_cron', flush=True)
    checked(sql((root/'supabase/testes/320_verificacao_lojas.sql').read_text()))
    print('PASS: revisão de loja, links e telefone, isolamento, edição e histórico', flush=True)
    checked(sql((root/'supabase/testes/330_radar_feed_nichos.sql').read_text()))
    print('PASS: nicho filtra antes de paginar e protege dados e região', flush=True)
    checked(sql((root/'supabase/testes/340_radar_avisos_nicho.sql').read_text()))
    print('PASS: avisos do Radar respeitam nicho, plano e preferências', flush=True)
    checked(sql((root/'supabase/testes/350_radar_arquivo.sql').read_text()))
    print('PASS: arquivamento do Radar protege histórico, autoria e estado', flush=True)
    checked(sql((root/'supabase/testes/360_admin_estatisticas.sql').read_text()))
    print('PASS: estatísticas separam receitas e propostas, preservam recortes e restringem papéis', flush=True)
    checked(sql((root/'supabase/testes/370_catalogo_regional.sql').read_text()))
    print('PASS: catálogo, cidade, campanhas e contatos verificados', flush=True)
    checked(sql((root/'supabase/testes/380_documentos_vendedor_pf.sql').read_text()))
    print('PASS: documentos PF privados, revisão autorizada, reenvio e limpeza', flush=True)
    checked(sql((root/'supabase/testes/390_moderacao_sensivel.sql').read_text()))
    print('PASS: termos sensíveis, publicação imediata, edição, revisão humana e isolamento do Radar', flush=True)
    migracao_moderacao = (root/'supabase/migrations/20261110121649_moderacao_sensivel_anuncios.sql').read_text()
    checked(sql((root/'supabase/testes/400_migracao_moderacao_sensivel.sql').read_text().replace(
        '-- REAPLICAR_MIGRACAO_MODERACAO_SENSIVEL', migracao_moderacao + '\n' + migracao_moderacao)))
    print('PASS: migração repetida libera retenções antigas e preserva conteúdo sensível, restrições e ajuda personalizada', flush=True)
    def solicitar_otp(i):
        return sql("select reservar_codigo_whatsapp('user_semcodigo',gen_random_uuid(),'5589999990088',repeat('a',64));")
    with ThreadPoolExecutor(max_workers=4) as pool:
        pedidos=list(pool.map(solicitar_otp,range(4)))
    for result in pedidos: checked(result)
    assert sum('reservado' in r.stdout for r in pedidos)==1, [r.stdout for r in pedidos]
    print('PASS: quatro envios simultâneos reservam um único código', flush=True)
    def confirmar_otp(i):
        return sql("select confirmar_codigo_whatsapp('user_semcodigo',(select id from whatsapp_desafios where usuario_id='user_semcodigo' and not cancelado),repeat('a',64));")
    with ThreadPoolExecutor(max_workers=4) as pool:
        confirmacoes=list(pool.map(confirmar_otp,range(4)))
    for result in confirmacoes: checked(result)
    assert sum('confirmado' in r.stdout for r in confirmacoes)==1, [r.stdout for r in confirmacoes]
    print('PASS: quatro confirmações simultâneas consomem o código uma única vez', flush=True)
    def reservar(i):
        return sql("begin; select reservar_criacao_asaas('60000000-0000-4000-a000-000000000026','sandbox'); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=4) as pool:
        reservas=list(pool.map(reservar,range(4)))
    for result in reservas: checked(result)
    assert sum(' t' in r.stdout for r in reservas)==1, [r.stdout for r in reservas]
    print('PASS: quatro conexões simultâneas reservam uma única criação de cobrança', flush=True)
    migracao_avisos = (root/'supabase/migrations/20261109195657_notificacoes_confiaveis.sql').read_text()
    checked(sql("""begin;
      update modelos_mensagem set texto='Texto personalizado da equipe' where chave='proposta_escolhida' and canal='notificacao';
      update configuracoes set valor='"Texto regional personalizado"' where chave='radar.aviso.proposta_escolhida.texto';
    """ + migracao_avisos + migracao_avisos + """
      do $$ begin
        assert (select texto='Texto personalizado da equipe' from modelos_mensagem where chave='proposta_escolhida' and canal='notificacao'), 'Texto personalizado foi substituído';
        assert not exists(select 1 from configuracoes where chave='radar.aviso.proposta_escolhida.texto' and valor <> '"Texto regional personalizado"'::jsonb), 'Configuração personalizada foi substituída';
        assert (select tgenabled='O' from pg_trigger where tgrelid='modelos_mensagem'::regclass and tgname='modelos_mensagem_proteger'), 'Protetor de modelos desabilitado';
      end $$;
      rollback;
    """))
    print('PASS: migração de avisos repetida preserva textos personalizados e protetor', flush=True)
    def propose(i):
        return sql(f"begin; set role authenticated; set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='user_cota'; select * from revelar_contato_radar('20000000-0000-4000-a000-00000000000{i}',null,'Oferta concorrente',10000); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=4) as pool:
        results=list(pool.map(propose,range(1,5)))
    successes=sum(r.returncode==0 for r in results)
    assert successes==3, f'Cota deveria aceitar 3 propostas, aceitou {successes}: {[r.stderr for r in results]}'
    assert all(r.returncode==0 or 'todas as propostas' in r.stderr for r in results)
    print('PASS: quatro respostas simultâneas respeitam a cota de três', flush=True)
    def publish(i):
        return sql(f"begin; set role authenticated; set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='user_cota'; select publicar_anuncio('30000000-0000-4000-a000-00000000000{i}'); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=3) as pool:
        results=list(pool.map(publish,range(1,4)))
    assert sum(r.returncode==0 for r in results)==1, [r.stderr for r in results]
    assert all(r.returncode==0 or 'limite de 1' in r.stderr for r in results), [r.stderr for r in results]
    print('PASS: três publicações simultâneas respeitam a única vaga do plano', flush=True)
    cat_sofa=re.search(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', sql("select id from categorias where slug='casas' and ativa;").stdout).group(0)
    def repeat(i):
        return sql(f"begin; set role authenticated; set request.jwt.claim.role='authenticated'; set request.jwt.claim.sub='user_comprador'; select criar_pedido_radar_site('10000000-0000-4000-a000-000000000002','Procuro armário de cozinha','Corrente',p_modo=>'propostas_prazo',p_prazo_horas=>72,p_categoria_id=>'{cat_sofa}'); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=4) as pool:
        results=list(pool.map(repeat,range(4)))
    for result in results: checked(result)
    checked(sql("do $$ begin assert (select count(*)=1 from radar_pedidos where chave_envio='10000000-0000-4000-a000-000000000002'), 'pedido duplicado'; end $$;"))
    print('PASS: quatro envios simultâneos criam um único pedido', flush=True)
    checked(sql("""
      update configuracoes set valor='true' where chave='moderacao.ia_ativa';
      update configuracoes set valor=to_jsonb(275+(select coalesce(sum(custo_centavos),0) from robo_uso where criado_em>=robo_inicio('mes')))
        where chave='robo.orcamento_mensal_centavos';
      insert into anuncios(id,vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
      select ('99000000-0000-4000-a000-00000000000'||n)::uuid,v.id,c.id,'Casa de avaliação concorrente','Corrente',100000,'{"finalidade":"Venda"}',
        array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_loja/99000000-0000-4000-a000-00000000000'||n||'/1.webp'],'rascunho'::status_anuncio
      from generate_series(1,2) n cross join vitrines_lojas v cross join categorias c where v.dono_id='user_loja' and c.slug='casas';
      update anuncios set status='em_analise',motivo_analise='Preço fora do normal para a categoria' where id::text like '99000000%';
    """))
    def reservar_ia(i):
        return sql("begin; select moderacao_ia_reservar(); select pg_sleep(0.1); commit;")
    with ThreadPoolExecutor(max_workers=4) as pool:
        results=list(pool.map(reservar_ia,range(4)))
    for result in results: checked(result)
    assert sum('"reserva"' in r.stdout for r in results)==1, [r.stdout for r in results]
    checked(sql("do $$ begin assert (select count(*)=1 from robo_uso where tipo='moderacao'), 'Reserva duplicada ou orçamento excedido'; end $$;"))
    print('PASS: quatro workers de IA reservam apenas uma chamada quando o orçamento permite uma', flush=True)
    # O congelamento toma o lock primeiro; as exclusões precisam aguardar e recusar.
    checked(sql("""
      insert into radar_pedidos(id,comprador_id,microrregiao_id,titulo,cidade)
       select ('94000000-0000-4000-a000-00000000000'||n)::uuid,'user_comprador',microrregiao_id,'Pedido de retenção concorrente','Corrente'
       from perfis cross join generate_series(1,2) n where id='user_comprador';
      insert into radar_propostas(pedido_id,vitrine_id,anuncio_id,mensagem)
       select ('94000000-0000-4000-a000-00000000000'||n)::uuid,id,
              case when n=2 then '99000000-0000-4000-a000-000000000001'::uuid end,'Proposta sob teste concorrente'
       from vitrines_lojas cross join generate_series(1,2) n where dono_id='user_loja';
    """))
    def conferir_retencao_concorrente(congelar, apagar):
        with ThreadPoolExecutor(max_workers=2) as pool:
            futuro=pool.submit(sql,"begin; set application_name='olaki-congelamento-teste'; "+congelar+"; select pg_sleep(1); commit;")
            for _ in range(40):
                trava=sql("select exists(select 1 from pg_stat_activity where application_name='olaki-congelamento-teste' and wait_event='PgSleep');")
                checked(trava)
                if ' t' in trava.stdout: break
                time.sleep(.01)
            else: raise AssertionError('Congelamento não iniciou para o teste concorrente')
            exclusao=pool.submit(sql,apagar)
            checked(futuro.result())
            resultado=exclusao.result()
        assert resultado.returncode != 0 and ('congelad' in resultado.stderr or 'retenção' in resultado.stderr), resultado.stderr
    conferir_retencao_concorrente(
      "update radar_pedidos set status='congelado' where id='94000000-0000-4000-a000-000000000001'",
      "delete from radar_propostas where pedido_id='94000000-0000-4000-a000-000000000001'")
    conferir_retencao_concorrente(
      "update radar_pedidos set status='congelado' where id='94000000-0000-4000-a000-000000000002'",
      "delete from anuncios where id='99000000-0000-4000-a000-000000000001'")
    checked(sql("update radar_pedidos set status='aberto' where id::text like '94000000%';"))
    conferir_retencao_concorrente(
      "update anuncios set status='congelado' where id='99000000-0000-4000-a000-000000000002'",
      "delete from perfis where id='user_loja'")
    checked(sql("""do $$ begin
      assert (select count(*)=2 from radar_propostas where pedido_id::text like '94000000%'), 'Proposta congelada perdida';
      assert exists(select 1 from anuncios where id='99000000-0000-4000-a000-000000000001'), 'Referência da oferta congelada perdida';
      assert exists(select 1 from perfis where id='user_loja'), 'Cascata perdeu a conta com retenção';
    end $$;"""))
    print('PASS: congelamento concorrente preserva proposta, anúncio referenciado e cascata da conta', flush=True)
    checked(sql("""
      update configuracoes set valor='true' where chave='robo.ativo';
      insert into perfis(id,microrregiao_id,nome,cidade)
        select 'user_akiconcorrente', id, 'Loja Aki Concorrente', 'Corrente' from microrregioes where slug='corrente-pi';
      insert into vitrines_lojas(dono_id,microrregiao_id,nome,slug,cidade,tipo,plano,teste_expira_em)
        select id,microrregiao_id,nome,'loja-aki-concorrente',cidade,'loja','teste',now()+interval '30 days'
        from perfis where id='user_akiconcorrente';
    """))
    def reservar_arte(_):
        return sql("begin; select aki_reservar_imagem('user_akiconcorrente',gen_random_uuid(),'banner',null,null)->>'estado'; select pg_sleep(0.1); commit;")
    with ThreadPoolExecutor(max_workers=4) as pool:
        artes=list(pool.map(reservar_arte,range(4)))
    for result in artes: checked(result)
    assert sum('nova' in r.stdout for r in artes)==1 and sum('sem_credito' in r.stdout for r in artes)==3, [r.stdout for r in artes]
    print('PASS: quatro pedidos simultâneos do Aki disputam um único crédito', flush=True)
    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select 'user_conviteconc891',id,'Loja convite concorrente','Corrente','5589999900896',now() from public.microrregioes where slug='corrente-pi';
      insert into public.vitrines_lojas(id,dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo)
      select '89100000-0000-4000-a000-000000000001','user_conviteconc891',microrregiao_id,'loja-convite-concorrente','Loja convite concorrente','Corrente','5589999900896','loja'
      from public.perfis where id='user_conviteconc891';"""))
    gerado=sql("begin; set local role authenticated; set local request.jwt.claim.sub='user_conviteconc891'; select public.convidar_gerente_loja('89100000-0000-4000-a000-000000000001','5589999900897'); commit;")
    checked(gerado)
    token_convite=re.search(r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}',gerado.stdout).group(0)
    def reservar_envio(_):
        return sql(f"begin; set local role authenticated; set local request.jwt.claim.sub='user_conviteconc891'; select public.convite_gerente_reservar_envio('89100000-0000-4000-a000-000000000001','{token_convite}','5589999900897'); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=2) as pool:
        envios=list(pool.map(reservar_envio,range(2)))
    for resultado in envios: checked(resultado)
    assert sum(bool(re.search(r'^\s*t\s*$', r.stdout, re.M)) for r in envios)==1, [r.stdout for r in envios]
    print('PASS: duas reservas simultâneas permitem um único envio de convite', flush=True)
    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select 'user_voucherconc890',id,'Loja concorrente','Corrente','5589999900894',now() from public.microrregioes where slug='corrente-pi';
      insert into public.voucher_campanhas(codigo,valido_ate) values ('CONCORRE890',now()+interval '1 month');"""))
    def resgatar_concorrente(_):
        return sql("begin; set local role authenticated; set local request.jwt.claim.sub='user_voucherconc890'; select public.resgatar_voucher('CONCORRE890'); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=2) as pool:
        tentativas=list(pool.map(resgatar_concorrente, range(2)))
    assert sum(r.returncode == 0 for r in tentativas) == 1, [(r.stdout,r.stderr) for r in tentativas]
    assert sum('Você já usou este cupom.' in r.stderr for r in tentativas) == 1
    checked(sql("do $$ begin assert (select count(*)=1 from public.voucher_atribuicoes where dono_id='user_voucherconc890' and acesso_promocional and resgatado_em is not null), 'voucher aplicado mais de uma vez'; end $$;"))
    print('PASS: resgate concorrente sem vitrine aplica o cupom uma única vez', flush=True)
    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select 'user_voucherpag890',id,'Loja com cobrança','Corrente','5589999900895',now() from public.microrregioes where slug='corrente-pi';
      insert into public.vitrines_lojas(dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo)
      select 'user_voucherpag890',microrregiao_id,'loja-pag-voucher-890','Loja com cobrança','Corrente','5589999900895','loja'
      from public.perfis where id='user_voucherpag890';
      insert into public.pagamentos(vitrine_id,microrregiao_id,tipo,plano_codigo,valor_centavos,status,meses,asaas_cobranca_id)
      select id,microrregiao_id,'assinatura','slim',2990,'pendente',1,'pay_concorrente890' from public.vitrines_lojas where dono_id='user_voucherpag890';"""))
    def confirmar_ou_resgatar(acao):
        if acao == 'confirmar': return sql("begin; select public.confirmar_pagamento('pay_concorrente890'); select pg_sleep(0.2); commit;")
        return sql("begin; set local role authenticated; set local request.jwt.claim.sub='user_voucherpag890'; select public.resgatar_voucher('CONCORRE890'); select pg_sleep(0.2); commit;")
    with ThreadPoolExecutor(max_workers=2) as pool:
        resultados=list(pool.map(confirmar_ou_resgatar,['confirmar','resgatar']))
    checked(resultados[0])
    assert resultados[1].returncode != 0 and ('plano atual' in resultados[1].stderr or 'pagamento de plano pendente' in resultados[1].stderr), resultados[1].stderr
    checked(sql("do $$ begin assert (select v.plano='slim' and (public.plano_efetivo(v)).codigo='slim' from public.vitrines_lojas v where v.dono_id='user_voucherpag890'), 'confirmação concorrente perdeu plano pago'; assert not exists(select 1 from public.voucher_atribuicoes where dono_id='user_voucherpag890'), 'recusa concorrente consumiu cupom'; end $$;"))
    print('PASS: confirmação e resgate simultâneos preservam o plano pago', flush=True)
    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select 'user_limiteconc890',id,'Loja limite concorrente','Corrente','5589999900899',now() from public.microrregioes where slug='corrente-pi';
      insert into public.vitrines_lojas(id,dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em)
      select '89000000-0000-4000-a000-000000000009','user_limiteconc890',microrregiao_id,'loja-limite-concorrente','Loja limite concorrente','Corrente','5589999900899','loja','full',now()+interval '1 month'
      from public.perfis where id='user_limiteconc890';
      update public.configuracoes set valor='"https://abc.supabase.co"' where chave='fotos.origem' and microrregiao_id is null;
      update public.configuracoes set valor='1' where chave='anuncio.fotos_minimo' and microrregiao_id is null;
      with itens as (select gen_random_uuid() as id,n from generate_series(1,11) n)
      insert into public.anuncios(id,vitrine_id,categoria_id,titulo,descricao,cidade,preco_centavos,atributos,status,fotos)
      select i.id,'89000000-0000-4000-a000-000000000009',c.id,'Produto limite concorrente '||i.n,'Produto fictício para verificar limites.','Corrente',10000,'{"estado":"usado"}','ativo',
        array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_limiteconc890/'||i.id||'/1.webp']
      from itens i cross join public.categorias c where c.slug='sofas-e-poltronas';
      update public.vitrines_lojas set plano_expira_em=now()-interval '1 second' where id='89000000-0000-4000-a000-000000000009';"""))
    def renovar_em_transacao():
        return sql("begin; select pg_advisory_xact_lock(890890); update public.vitrines_lojas set plano_expira_em=now()+interval '30 days' where id='89000000-0000-4000-a000-000000000009'; select pg_sleep(1); commit;")
    with ThreadPoolExecutor(max_workers=1) as pool:
        renovacao=pool.submit(renovar_em_transacao)
        for _ in range(50):
            prova=sql("select pg_try_advisory_lock(890890);")
            checked(prova)
            if re.search(r'^\s*f\s*$',prova.stdout,re.M): break
            time.sleep(.05)
        else: raise RuntimeError('Renovação não obteve a trava de teste')
        checked(sql("select public.aplicar_limite_loja_gratis();"))
        checked(renovacao.result())
    checked(sql("do $$ begin assert (select count(*)=11 from public.anuncios where vitrine_id='89000000-0000-4000-a000-000000000009' and status='ativo'), 'rotina pausou anúncio após renovação'; end $$;"))
    print('PASS: renovação concorrente impede pausa de anúncios', flush=True)
    verificar_radar_piloto(container, sql, checked, radar_fechado)
    print('PASS: autorização da fila sob SAIR/VOLTAR concorrentes nos três produtores e opt-in durante fechamento', flush=True)
    evolution = run('node', 'supabase/testes/radar_evolution_local.cjs', container, cwd=root)
    checked(evolution)
    print(evolution.stdout, end='', flush=True)

    verificar_compliance_concorrente(container, sql, checked, (root/"supabase/testes/902_compliance_revisao_manual.sql").read_text())
    print("PASS: liberação/limpeza concorrentes, retry e rollback Item 26", flush=True)

    checked(sql('begin;\n'+(root/'supabase/migrations/20261203035000_medicao_consentida.sql').read_text()+'\ncommit;'))
    checked(sql((root/'supabase/testes/910_medicao_consentida.sql').read_text()))
    checked(sql((root/'supabase/testes/160_busca_filtros.sql').read_text()))
    print('PASS: atualização Item 31 sobre legado testado, nova coorte e busca legítima preservada', flush=True)
    checked(sql((root/'supabase/migrations/20261203035200_admin_lancamento.sql').read_text()))
    checked(sql((root/'supabase/testes/911_admin_lancamento.sql').read_text()))
    print('PASS: Admin lançamento final, autorização e supressão', flush=True)
    checked(sql((root/'supabase/migrations/20261203035400_medicao_retencao.sql').read_text()))
    checked(sql((root/'supabase/testes/913_medicao_retencao.sql').read_text()))
    print('PASS: retenção opcional 180 dias, legado, transição, fatos e repetição', flush=True)
    # Etapa 1 (27/12/2026): proteger o que já está no ar.
    checked(sql((root/'supabase/testes/915_config_protecao.sql').read_text()))
    print('PASS: ambiente de cobrança só pelo administrador principal', flush=True)
    checked(sql((root/'supabase/testes/916_acesso_equipe.sql').read_text()))
    print('PASS: acesso da equipe, administrador principal, exclusão de loja e proteção do perfil', flush=True)
    checked(sql((root/'supabase/testes/917_falhas_sistema.sql').read_text()))
    print('PASS: falhas e alarme: registro, leitura só do administrador, resolução e checagem', flush=True)
    checked(sql((root/'supabase/testes/918_conversas_lado_excluido.sql').read_text()))
    print('PASS: conversas: quem saiu, plano do Radar e leitura da equipe', flush=True)
    checked(sql((root/'supabase/testes/919_registros_acesso.sql').read_text()))
    print('PASS: baixar dados, registro de acesso a documentos, exportações e histórico da equipe', flush=True)
    checked(sql((root/'supabase/testes/920_travas_e_funcoes.sql').read_text()))
    print('PASS: travas do banco: palavras, WhatsApp, propostas, configurações, categorias, gerente e medição', flush=True)
    checked(sql((root/'supabase/testes/921_linha_de_partida.sql').read_text()))
    print('PASS: linha de partida do administrador: acesso, período, totais e dias', flush=True)
    checked(sql((root/'supabase/testes/922_textos_legais_guarda.sql').read_text()))
    print('PASS: textos legais: pendência recusada ao publicar e versão do aviso de WhatsApp gravada', flush=True)
    checked(sql((root/'supabase/testes/923_ia_sem_retencao.sql').read_text()))
    print('PASS: IA sem retenção: chave nasce ligada e não é pública', flush=True)
    # Etapa 1 (27/12/2026): consertos da revisão independente do banco.
    checked(sql((root/'supabase/testes/926_revisao_banco.sql').read_text()))
    print('PASS: revisão do banco: chave de documentos, conta da equipe na lixeira, cadastro e colunas das verificações', flush=True)
    checked(sql((root/'supabase/testes/927_equipe_loja_guarda.sql').read_text()))
    print('PASS: loja de membro da equipe só pelo administrador principal nas ações do painel; loja de cliente segue', flush=True)
    checked(sql((root/'supabase/testes/930_equipe_so_principal.sql').read_text()))
    print('PASS: só o administrador principal muda ou tira quem é da equipe e cria administrador', flush=True)
    # Etapa 2 (28/12/2026): tirar as pedras do caminho.
    checked(sql((root/'supabase/testes/931_codigo_whatsapp.sql').read_text()))
    print('PASS: código do WhatsApp: número de outra conta, tetos diários desligados por padrão e DDD da região', flush=True)
    checked(sql((root/'supabase/testes/932_denuncias.sql').read_text()))
    print('PASS: denúncias: não do próprio anúncio; WhatsApp confirmado só com a chave ligada', flush=True)
    # A suíte aplica a medição consentida (20261203035000) só lá no fim, o que desfaz a leitura do
    # administrador dada depois. No ar a ordem é a certa; aqui ela é reposta antes de conferir.
    checked(sql((root/'supabase/migrations/20261228040000_busca_radar.sql').read_text()))
    checked(sql((root/'supabase/testes/934_busca_radar.sql').read_text()))
    print('PASS: buscas sem resultado só pelo administrador e chave do contato direto do Radar desligada', flush=True)
    # Mercado Premiado (02/01/2027).
    checked(sql("do $$ begin assert (select count(*)=0 from public.premiado_telefones), 'a migração guardou número de WhatsApp com o programa desligado'; end $$;"))
    premiado_base = sql((root/'supabase/testes/940_premiado_base.sql').read_text())
    checked(premiado_base)
    assert 'WARNING:  Ajuste premiado.loja_anuncios_minimo' in premiado_base.stderr, 'ajuste estragado sem aviso no registro do banco'
    print('PASS: Mercado Premiado: períodos, números ao acaso e quem participa', flush=True)
    # Corridas em conexões separadas: período novo, origem repetida, limite e últimos números livres.
    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select v.id,m.id,'Pessoa da corrida','Corrente',v.zap,now() from public.microrregioes m,
        (values ('user_prConcA','5589999940101'),('user_prConcB','5589999940102')) v(id,zap) where m.slug='corrente-pi';
      update public.configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id is null;"""))
    def dar_premiado(pedido):
        pessoa, origem, quantos = pedido
        return sql(f"""begin; select public.premiado_dar_numeros('{pessoa}','anuncio','{origem}',{quantos},'valendo','2031-03-10 12:00-03');
          select pg_sleep(0.2); commit;""")
    def corrida_premiado(pedidos, total, caso):
        with ThreadPoolExecutor(max_workers=len(pedidos)) as pool:
            for resultado in pool.map(dar_premiado, pedidos): checked(resultado)
        checked(sql(f"""do $$ declare n integer; begin
          select count(*) into n from public.premiado_numeros where usuario_id like 'user_prConc%';
          assert n={total}, '{caso}: '||n;
          assert (select count(*)=1 from public.premiado_edicoes), 'período duplicado';
        end $$;"""))
    corrida_premiado([('user_prConcA','c1',3),('user_prConcA','c1',3),('user_prConcB','c2',3),('user_prConcB','c3',3)], 9, 'período novo e origem repetida')
    checked(sql("update public.configuracoes set valor='10' where chave='premiado.limite_periodo' and microrregiao_id is null;"))
    corrida_premiado([('user_prConcA','c4',5),('user_prConcA','c5',5)], 16, 'limite de 10 por pessoa')
    checked(sql("""update public.configuracoes set valor='0' where chave='premiado.limite_periodo' and microrregiao_id is null;
      insert into public.premiado_numeros(edicao_id,numero,acao,origem,ordem)
      select e.id,lpad(g::text,5,'0'),'captura','cheio',g from public.premiado_edicoes e, generate_series(0,99999) g
       where not exists(select 1 from public.premiado_numeros n where n.edicao_id=e.id and n.numero=lpad(g::text,5,'0'))
       order by g limit 99981;"""))
    corrida_premiado([('user_prConcA','c6',2),('user_prConcB','c7',2)], 19, 'três últimos números livres')
    checked(sql("""delete from public.premiado_numeros; delete from public.premiado_edicoes;
      delete from public.notificacoes where chave like 'premiado:%';
      delete from public.perfis where id in ('user_prConcA','user_prConcB');
      update public.configuracoes set valor='false' where chave='premiado.ligado' and microrregiao_id is null;"""))
    print('PASS: Mercado Premiado: pedidos juntos não duplicam período, origem nem número', flush=True)
    premiado_acoes = sql((root/'supabase/testes/941_premiado_acoes.sql').read_text())
    checked(premiado_acoes)
    assert premiado_acoes.stderr.count('WARNING:  Mercado Premiado') >= 6, 'falha do Premiado sem aviso no registro do banco'
    print('PASS: Mercado Premiado: ações que dão e tiram números', flush=True)
    verificar_premiado(sql, checked)
    print('PASS: Mercado Premiado: aprovações, vendas e restaurações juntas contam certo e nunca falham', flush=True)
    checked(sql((root/'supabase/testes/942_premiado_indicacao.sql').read_text()))
    checked(sql("delete from public.perfis where id like 'user\\_pre942_';"))
    print('PASS: Mercado Premiado: indicação, suspeitos e decisão', flush=True)
    verificar_indicacao(sql, checked)
    print('PASS: Mercado Premiado: confirmações, registros e decisões juntos rendem uma vez só', flush=True)
    verificar_ligar(sql, checked)
    print('PASS: Mercado Premiado: ligar junto com confirmações não perde número, e ligar sem a carga não liga', flush=True)
    checked(sql((root/'supabase/testes/943_premiado_regulamento.sql').read_text()))
    # Rodar a migração de novo não pode duplicar as dúvidas nem desfazer o que foi mudado no painel.
    regulamento = (root/'supabase/migrations/20270102040000_premiado_regulamento_ajuda.sql').read_text()
    checked(sql("""create table public.premiado_ajuda_antes as select to_jsonb(p) as linha from public.ajuda_perguntas p where false;
      update public.ajuda_perguntas set resposta='Resposta mudada no painel.' where categoria='premiado' and pergunta='Como recebo o prêmio?';
      delete from public.ajuda_perguntas where categoria='premiado' and pergunta='Quando a lista fecha?';
      update public.ajuda_categorias set nome='Nome mudado no painel' where slug='premiado';
      insert into public.premiado_ajuda_antes select to_jsonb(p) from public.ajuda_perguntas p;"""))
    checked(sql('begin;\n'+regulamento+'\ncommit;'))
    checked(sql("""do $$ begin
        assert (select count(*)=9 from public.ajuda_perguntas where categoria='premiado'), 'a segunda vez mexeu nas dúvidas';
        assert (select jsonb_agg(to_jsonb(p) order by p.id) from public.ajuda_perguntas p)
             = (select jsonb_agg(linha order by (linha->>'id')::uuid) from public.premiado_ajuda_antes), 'a segunda vez mudou a Ajuda';
        assert (select nome='Nome mudado no painel' from public.ajuda_categorias where slug='premiado'), 'a segunda vez mudou o assunto';
      end $$;
      drop table public.premiado_ajuda_antes;
      update public.ajuda_categorias set nome='Mercado Premiado' where slug='premiado';"""))
    print('PASS: Mercado Premiado: regulamento sem aceite e dúvidas que não duplicam', flush=True)
    sorteio = sql((root/'supabase/testes/944_premiado_sorteio.sql').read_text())
    checked(sorteio)
    assert 'WARNING:  Mercado Premiado: aviso do resultado' in sorteio.stderr, 'aviso que falhou sem registro no banco'
    print('PASS: Mercado Premiado: resultado da Loteria Federal, prévia, confirmação e entrega', flush=True)
    demorou = verificar_sorteio(sql, checked)
    print(f'PASS: Mercado Premiado: confirmação junto com outro toque, correção, bloqueio e exclusão da conta não troca o ganhador; digitar junto com a busca, vale o que gravou primeiro (5 mil avisos em {demorou:.1f} s)', flush=True)
    avisos = sql((root/'supabase/testes/945_premiado_avisos.sql').read_text())
    checked(avisos)
    assert avisos.stderr.count('WARNING:  Mercado Premiado') >= 4, 'lembrete que falhou sem aviso no registro do banco'
    print('PASS: Mercado Premiado: lembrete só no dia e na hora, para quem pode pegar, com aparelhos de endereço conferido', flush=True)
    verificar_lembrete(sql, checked)
    print('PASS: Mercado Premiado: duas rotinas do lembrete juntas avisam uma vez só', flush=True)
    checked(sql((root/'supabase/testes/946_premiado_jornada.sql').read_text()))
    print('PASS: Mercado Premiado: jornada inteira, do link ao ganhador, baixar os dados e apagar a conta', flush=True)
    checked(sql((root/'supabase/testes/947_premiado_dados_pessoa.sql').read_text()))
    print('PASS: Mercado Premiado: baixar meus dados sem contar do amigo, conta apagada sem vínculo e falhas por 90 dias', flush=True)

finally:
    run('docker','stop',container)
