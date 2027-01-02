"""Mercado Premiado: toques e aprovações ao mesmo tempo, em conexões do banco descartável."""
import time
from concurrent.futures import ThreadPoolExecutor

A, B = 'user_pcA', 'user_pcB'


def ferramentas(sql, checked):
    def juntos(*comandos):
        """Cada comando na sua transação, todas ao mesmo tempo. Nenhuma ação principal pode falhar."""
        with ThreadPoolExecutor(max_workers=len(comandos)) as pool:
            resultados = list(pool.map(lambda c: sql(f"begin; {c}; select pg_sleep(0.2); commit;"), comandos))
        for resultado in resultados:
            checked(resultado)
        return resultados

    def confere(condicao, caso):
        checked(sql(f"do $$ begin assert ({condicao}), '{caso}'; end $$;"))

    def ajuste(nome, valor):
        checked(sql(f"update public.configuracoes set valor='{valor}' where chave='premiado.{nome}' and microrregiao_id is null;"))
    return juntos, confere, ajuste


def verificar_premiado(sql, checked):
    juntos, confere, ajuste = ferramentas(sql, checked)

    def anuncios(dono, *ids, status='rascunho'):
        checked(sql(f"""insert into public.anuncios(id,vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status)
          select i::uuid,v.id,c.id,'Sofá de teste','Corrente',10000,'{{"estado":"novo"}}',
                 array['https://abc.supabase.co/storage/v1/object/public/anuncios/{dono}/x/1.webp'],'{status}'
            from unnest(array{[chave(i) for i in ids]}) i, public.vitrines_lojas v, public.categorias c
           where v.dono_id='{dono}' and c.slug='sofas-e-poltronas';"""))

    def chave(n):
        return f'94100000-0000-4000-a000-{n:012d}'

    def publicar(n):
        return f"update public.anuncios set status='ativo' where id='{chave(n)}'"

    def anotou(caso):
        """Quem ficou sem número por espera aparece na lista de falhas, com a pessoa, e no cartão da tela Hoje."""
        confere(f"exists (select 1 from public.premiado_falhas where codigo='55P03' and usuario_id in ('{A}','{B}')) "
                "and (select contagem>0 from public.falhas_sistema where tipo='premiado_numero')", caso)

    def zerar():
        checked(sql("delete from public.premiado_falhas; delete from public.falhas_sistema where tipo='premiado_numero'; delete from public.premiado_numeros; delete from public.anuncios where id::text like '94100000-%';"))

    def conta(pessoa, acao):
        return f"(select count(*) from public.premiado_numeros where usuario_id='{pessoa}' and acao='{acao}' and estado='valendo')"

    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
        select x.id,m.id,'Pessoa Concorrente','Corrente',x.zap,now() from public.microrregioes m,
          (values ('user_pcA','5589999942001'),('user_pcB','5589999942002')) x(id,zap) where m.slug='corrente-pi';
      insert into public.vitrines_lojas(dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em)
        select id,microrregiao_id,lower(replace(id,'_','-')),'Loja '||id,cidade,whatsapp,'loja','full',now()+interval '90 days'
          from public.perfis where id like 'user_pc%';"""))
    ajuste('ligado', 'true')
    ajuste('dias_captura', '[0,1,2,3,4,5,6]')

    # 1. Dois toques em "Pegar meu número", em duas abas
    toque = f"""set local role authenticated; set local request.jwt.claim.role='authenticated';
      set local request.jwt.claim.sub='{A}'; select 'resposta:'||resultado from public.premiado_capturar()"""
    respostas = sorted(r.stdout.split('resposta:')[1].split()[0] for r in juntos(toque, toque))
    assert respostas == ['ja_pegou', 'pegou'], respostas
    confere("(select count(*) from public.premiado_numeros)=1", 'dois toques: uma linha')
    print('PASS: dois toques juntos dão um número só', flush=True)
    zerar()

    # 2. Três anúncios da mesma loja aprovados juntos: um só é o primeiro, e a loja rende uma vez
    anuncios(A, 1, 2, 3)
    juntos(publicar(1), publicar(2), publicar(3))
    confere(f"{conta(A, 'anuncio')}=7 and {conta(A, 'loja')}=5", 'três aprovados juntos: 5+1+1 e 5 da loja')

    # 3. Vendidos juntos não passam do máximo
    ajuste('vendidos_maximo', '1')
    juntos(*[f"update public.anuncios set status='vendido' where id='{chave(n)}'" for n in (1, 2, 3)])
    confere(f"{conta(A, 'vendido')}=1", 'vendidos juntos respeitam o máximo')
    ajuste('vendidos_maximo', '5')
    zerar()

    # 4. Restaurar o primeiro e publicar outro juntos: um bônus só
    anuncios(A, 1, 2)
    checked(sql(publicar(1) + ';'))
    checked(sql(f"""begin; set local olaki.lixeira='1'; update public.anuncios set status='excluido',excluido_em=now(),status_antes_exclusao='ativo'
      where id='{chave(1)}'; commit;"""))
    confere(f"{conta(A, 'anuncio')}=0", 'apagado cedo')
    juntos(publicar(2), f"""set local olaki.lixeira='1'; update public.anuncios set status='pausado',excluido_em=null,status_antes_exclusao=null
      where id='{chave(1)}'""")
    confere(f"{conta(A, 'anuncio')}=6", 'restaurar e publicar juntos: 5+1')
    zerar()

    # 5. Pedidos do Radar de duas pessoas, aprovados em ordem trocada por duas transações: as duas gravam,
    #    mesmo que alguém fique sem número. (Com anúncios, as lojas já se travariam sem o Premiado.)
    checked(sql(f"""insert into public.radar_pedidos(comprador_id,microrregiao_id,titulo,cidade,status)
      select p.id,p.microrregiao_id,'Procuro sofá '||x.vez,'Corrente','em_analise'
        from public.perfis p, (values ('um'),('dois')) x(vez) where p.id in ('{A}','{B}');"""))

    def aprovar(dono, vez):
        return f"update public.radar_pedidos set status='aberto' where comprador_id='{dono}' and titulo='Procuro sofá {vez}'"
    resultados = juntos(f"{aprovar(A, 'um')}; select pg_sleep(0.2); {aprovar(B, 'um')}",
                        f"{aprovar(B, 'dois')}; select pg_sleep(0.2); {aprovar(A, 'dois')}")
    assert any('WARNING:  Mercado Premiado' in r.stderr for r in resultados), 'as transações não chegaram a se travar'
    confere(f"(select count(*) from public.radar_pedidos where comprador_id in ('{A}','{B}') and status='aberto')=4", 'ordem trocada: tudo aprovado')
    confere(f"{conta(A, 'radar')} in (0,3) and {conta(B, 'radar')} in (0,3)", 'ordem trocada: o prêmio sai inteiro ou não sai')
    anotou('ordem trocada: a falha fica anotada')
    zerar()

    # 6. Publicar quatro anúncios de uma vez enquanto outra transação já segura a conta e espera por um deles,
    #    na ordem da exclusão e do bloqueio da conta. As duas gravam: o Premiado desiste antes de o banco
    #    cancelar a outra, e as esperas dos quatro não se somam.
    anuncios(A, 1, 2, 3, 4)
    mexer = f"update public.anuncios set titulo='Sofá de teste dois' where id='{chave(1)}'"
    resultados = juntos(f"{mexer}; select pg_sleep(0.3); {'; '.join(publicar(n) for n in (1, 2, 3, 4))}",
                        f"select 1 from public.perfis where id='{A}' for update; select pg_sleep(0.1); {mexer}")
    assert 'WARNING:  Mercado Premiado' in resultados[0].stderr, 'a publicação não chegou a esperar a conta'
    confere("(select count(*) from public.anuncios where id::text like '94100000-%' and status='ativo')=4", 'conta presa: tudo publicado')
    anotou('conta presa: a falha fica anotada')
    confere("(select count(*) from public.premiado_falhas where acao='anuncio')=4", 'conta presa: uma anotação por anúncio')
    zerar()

    # 7. O cartão da tela Hoje preso por outra transação não segura a publicação: a lista anota assim mesmo
    anuncios(A, 1)
    juntos(f"select 1 from public.perfis where id='{A}' for update; select public.registrar_falha('premiado_numero'); select pg_sleep(1.2)",
           f"select pg_sleep(0.3); {publicar(1)}; do $$ begin assert clock_timestamp()-now()<interval '1 second', 'esperou o cartão'; end $$")
    confere(f"(select status='ativo' from public.anuncios where id='{chave(1)}') and (select count(*) from public.premiado_falhas where origem='{chave(1)}' and usuario_id='{A}')=1", 'cartão preso: publicou e anotou')
    zerar()

    checked(sql("""delete from public.premiado_numeros; delete from public.premiado_edicoes;
      delete from public.perfis where id like 'user_pc%';"""))
    ajuste('ligado', 'false')
    ajuste('dias_captura', '[1, 5]')


def verificar_trava(sql, colar, texto, ultima):
    """Um arquivo do Premiado colado inteiro no editor SQL (uma consulta só, sem begin) com o site gravando na última
    tabela que ele muda: desiste em 3 segundos e não deixa nada pela metade. Quem chama aplica o arquivo de verdade depois."""
    with ThreadPoolExecutor(max_workers=1) as pool:
        presa = pool.submit(sql, f'begin; lock table public.{ultima} in row exclusive mode; select pg_sleep(4.5); commit;')
        time.sleep(0.4)
        inicio = time.monotonic()
        colado = colar(texto)
        demorou = time.monotonic() - inicio
        assert presa.result().returncode == 0
    assert colado.returncode and 'lock timeout' in colado.stderr and 2.5 < demorou < 4, (demorou, colado.stderr)


# Contas que já existiam quando a migração da indicação chegou (o teste 942 confere o registro dos números ao ligar).
PRE_INDICACAO = """insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,criado_em)
  select x.id,m.id,'Conta anterior','Corrente',x.zap,x.confirmou,x.criou from public.microrregioes m,
    (values ('user_pre942a','5589999942901',timestamptz '2026-03-04 05:06:07-03',timestamptz '2026-03-01 00:00-03'),
            ('user_pre942b','5589999942902',null,timestamptz '2026-03-01 00:00-03'),
            ('user_pre942c','5589999942903',timestamptz '2026-03-04 05:59:59.5-03',timestamptz '2026-03-04 06:00-03')) x(id,zap,confirmou,criou)
   where m.slug='corrente-pi';"""


def verificar_indicacao(sql, checked):
    """Indicação: confirmações, registros e decisões ao mesmo tempo. Nunca rende duas vezes e nunca derruba a confirmação."""
    juntos, confere, ajuste = ferramentas(sql, checked)
    R1, R2, ADM = 'user_pdR1', 'user_pdR2', 'user_pdAdmin'

    def zap(n):
        return f'55899999{44000 + n:05d}'

    def conta(pessoa, numero=None, regiao='corrente-pi', dias=0):
        checked(sql(f"""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,criado_em)
          select '{pessoa}',id,'Pessoa Indicada','Corrente',{f"'{zap(numero)}',now()" if numero else 'null,null'},now()-interval '{dias} days'
            from public.microrregioes where slug='{regiao}';"""))

    def com_codigo(quem):
        """O link da pessoa, pelo caminho do site: o aparelho é gravado antes."""
        return (f"begin; select public.premiado_marcar_origem('{quem}','aparelho-{quem}',null); set local request.jwt.claim.role='authenticated'; "
                f"set local request.jwt.claim.sub='{quem}'; select public.premiado_meu_codigo(); commit;")

    def registrar(quem, amigo):
        return f"select 'resposta:'||public.premiado_registrar_indicacao('{amigo}',(select codigo from public.premiado_codigos where usuario_id='{quem}'),null,null)"

    def indicar(quem, *amigos):
        for amigo in amigos:
            conta(amigo)
            checked(sql(registrar(quem, amigo)))

    def confirmar(pessoa, numero):
        """O mesmo caminho do site: código enviado e digitado."""
        resumo = 'b' * 64
        checked(sql(f"insert into public.whatsapp_desafios(id,usuario_id,numero,resumo,envio) values (gen_random_uuid(),'{pessoa}','{zap(numero)}','{resumo}','enviado');"))
        return f"""select 'resposta:'||public.confirmar_codigo_whatsapp('{pessoa}',(select id from public.whatsapp_desafios
          where usuario_id='{pessoa}' and consumido_em is null order by criado_em desc limit 1),'{resumo}')"""

    def respostas(resultados):
        return sorted(r.stdout.split('resposta:')[1].split()[0] for r in resultados)

    def decidir(amigo, aprovar='true'):
        return f"""set local request.jwt.claim.role='authenticated'; set local request.jwt.claim.sub='{ADM}';
          select 'resposta:'||(public.admin_premiado_decidir((select id from public.premiado_indicacoes where indicado_id='{amigo}'),{aprovar},null)->>'estado')"""

    def tem(pessoa, acao, estado='valendo'):
        return f"(select count(*) from public.premiado_numeros where usuario_id='{pessoa}' and acao='{acao}' and estado='{estado}')"

    def situacao(amigo):
        return f"(select estado||coalesce(':'||motivo,'') from public.premiado_indicacoes where indicado_id='{amigo}')"

    def zerar():
        checked(sql("""delete from public.premiado_falhas; delete from public.falhas_sistema where tipo='premiado_numero'; delete from public.premiado_indicacoes;
          delete from public.premiado_numeros; delete from public.premiado_telefones; delete from public.perfis where id like 'user_pdA_' or id like 'user_pdN_';"""))

    checked(sql("""insert into public.microrregioes(slug,nome) values ('premiado-corrida','Região de teste da corrida');"""))
    conta(R1, 1, dias=30)
    conta(R2, 2, 'premiado-corrida', dias=30)
    conta(ADM, 3, dias=30)
    checked(sql(f"update public.perfis set e_admin=true where id='{ADM}';"))
    ajuste('ligado', 'true')
    for quem in (R1, R2):
        checked(sql(com_codigo(quem)))

    # 1. Duas contas confirmam o mesmo número juntas: uma confirma, a outra é recusada, e rende uma vez
    indicar(R1, 'user_pdA1', 'user_pdA2')
    r = respostas(juntos(confirmar('user_pdA1', 10), confirmar('user_pdA2', 10)))
    assert r == ['confirmado', 'numero_vinculado'], r
    confere(f"{tem(R1, 'indicou')}=5 and (select count(*) from public.premiado_numeros where acao='indicado')=2", 'mesmo número junto: rende uma vez')
    zerar()

    # 2. O mesmo celular com e sem o 9, em duas contas ao mesmo tempo: para o site são dois, para o Premiado é um
    indicar(R1, 'user_pdA1', 'user_pdA2')
    sem9 = zap(11)[:4] + zap(11)[5:]
    juntos(confirmar('user_pdA1', 11), f"update public.perfis set whatsapp='{sem9}',whatsapp_verificado_em=clock_timestamp() where id='user_pdA2'")
    confere("(select count(*) from public.premiado_telefones)=1 and (select count(*) from public.premiado_numeros where acao='indicado')<=2 "
            "and (select count(*) from public.premiado_indicacoes where estado='valendo')<=1", 'com e sem o 9 junto: no máximo uma')
    # E o crédito não some: saiu inteiro para um dos dois, ou está na lista do painel esperando a aprovação
    confere(f"case when exists (select 1 from public.premiado_indicacoes where estado='valendo') "
            f"then {tem(R1, 'indicou')}=5 and (select count(*) from public.premiado_numeros where acao='indicado')=2 "
            "else exists (select 1 from public.premiado_indicacoes where estado='em_analise' and motivo='falha_no_credito') end",
            'com e sem o 9 junto: o crédito saiu ou espera no painel')
    zerar()

    # 3. Número passado adiante: uma conta solta enquanto a outra confirma
    indicar(R1, 'user_pdA1', 'user_pdA2')
    juntos(confirmar('user_pdA1', 12))
    soltar, pegar = confirmar('user_pdA1', 13), confirmar('user_pdA2', 12)
    juntos(soltar, f"select pg_sleep(0.1); {pegar}")
    confere(f"{situacao('user_pdA2')}='recusada:whatsapp_repetido' and {tem(R1, 'indicou')}=5", 'número solto e pego junto: rende uma vez')
    zerar()

    # 4. Registrar a indicação e confirmar o WhatsApp juntos, nas duas ordens: sempre um crédito
    for antes, depois in ((0, 0.05), (0.05, 0)):
        conta('user_pdA1')
        confirma = confirmar('user_pdA1', 14)
        r = respostas(juntos(f"select pg_sleep({antes}); {registrar(R1, 'user_pdA1')}", f"select pg_sleep({depois}); {confirma}"))
        assert r == ['confirmado', 'registrada'], r
        confere(f"{situacao('user_pdA1')}='valendo' and {tem(R1, 'indicou')}=5 and {tem('user_pdA1', 'indicado')}=2", 'registro e confirmação juntos')
        zerar()

    # 5. Dois links ao mesmo tempo: vale um
    conta('user_pdA1', 15)
    r = respostas(juntos(registrar(R1, 'user_pdA1'), registrar(R2, 'user_pdA1')))
    assert r == ['ja_tinha', 'registrada'], r
    confere(f"{tem(R1, 'indicou')}+{tem(R2, 'indicou')}=5 and {tem('user_pdA1', 'indicado')}=2", 'dois links juntos')
    zerar()

    # 6. Três amigos da mesma pessoa confirmam juntos: todos rendem, e o alerta do dia conta certo
    ajuste('indicacoes_dia_alerta', '2')
    indicar(R1, 'user_pdA1', 'user_pdA2', 'user_pdA3')
    checked(sql("begin; select public.premiado_edicao_atual(id) from public.microrregioes where slug='corrente-pi'; commit;"))
    comandos = [confirmar(f'user_pdA{n}', 15 + n) for n in (1, 2, 3)]
    with ThreadPoolExecutor(max_workers=3) as pool:      # sem a pausa: as três só se cruzam pelo tempo da própria confirmação
        for r in pool.map(lambda c: sql(f'begin; {c}; commit;'), comandos):
            checked(r)
    confere(f"{tem(R1, 'indicou')}=10 and {tem(R1, 'indicou', 'em_analise')}=5 and (select count(*) from public.premiado_indicacoes where suspeitas=array['muitas_no_dia'])=1", 'três juntos, alerta acima de dois')
    ajuste('indicacoes_dia_alerta', '10')
    zerar()

    # 7. Quem indicou está preso por outra transação: a confirmação não espera, a indicação fica guardada e a
    #    aprovação, a ação do amigo e o registro repetido, todos juntos, dão os números uma vez só
    indicar(R1, 'user_pdA1')
    confirma = confirmar('user_pdA1', 20)
    juntos(f"select 1 from public.perfis where id='{R1}' for update; select pg_sleep(1.2)",
           f"select pg_sleep(0.3); {confirma}; do $$ begin assert clock_timestamp()-now()<interval '1 second', 'a confirmação esperou'; end $$")
    confere(f"{situacao('user_pdA1')}='em_analise:falha_no_credito' and (select whatsapp_verificado_em is not null from public.perfis where id='user_pdA1') "
            "and (select count(*) from public.premiado_numeros)=0", 'pessoa presa: confirmou e a indicação ficou guardada')
    confere("(select count(*) from public.premiado_falhas where codigo='55P03' and acao='indicacao' and usuario_id='user_pdA1')=1", 'pessoa presa: falha anotada')
    with ThreadPoolExecutor(max_workers=4) as pool:
        resultados = list(pool.map(lambda c: sql(f'begin; {c}; commit;'), [decidir('user_pdA1'), decidir('user_pdA1'), registrar(R1, 'user_pdA1'), registrar(R1, 'user_pdA1')]))
    for r in resultados:
        assert r.returncode == 0 or 'já foi decidida' in r.stderr, r.stderr
    confere(f"{situacao('user_pdA1')}='valendo' and {tem(R1, 'indicou')}=5 and {tem('user_pdA1', 'indicado')}=2", 'todas as saídas juntas: uma vez só')
    zerar()

    # 8. Travas cruzadas: cada transação confirma um amigo de uma região e depois um da outra, em ordem trocada.
    #    Nenhuma confirmação é cancelada pelo banco, e o que não rendeu na hora é aprovado depois
    indicar(R1, 'user_pdA1', 'user_pdA2')
    indicar(R2, 'user_pdN1', 'user_pdN2')
    c = {p: confirmar(p, n) for p, n in (('user_pdA1', 21), ('user_pdA2', 22), ('user_pdN1', 23), ('user_pdN2', 24))}
    juntos(f"{c['user_pdA1']}; select pg_sleep(0.3); {c['user_pdN1']}", f"{c['user_pdN2']}; select pg_sleep(0.3); {c['user_pdA2']}")
    confere("(select count(*) from public.perfis where (id like 'user_pdA_' or id like 'user_pdN_') and whatsapp_verificado_em is not null)=4", 'ordem trocada: todos confirmados')
    for amigo in c:
        r = sql(f'begin; {decidir(amigo)}; commit;')
        assert r.returncode == 0 or 'já foi decidida' in r.stderr, r.stderr
    confere(f"{tem(R1, 'indicou')}=10 and {tem(R2, 'indicou')}=10 and (select count(*) from public.premiado_numeros where acao='indicado')=8", 'ordem trocada: nada se perdeu')
    zerar()

    # 9. Registros cruzados entre duas regiões, com todo mundo já confirmado: nenhum trava o outro
    for n, regiao in ((1, 'premiado-corrida'), (2, 'premiado-corrida'), (3, 'corrente-pi'), (4, 'corrente-pi')):
        conta(f'user_pdN{n}', 24 + n, regiao)
    with ThreadPoolExecutor(max_workers=4) as pool:
        for r in pool.map(lambda x: sql(f'begin; {registrar(*x)}; commit;'), [(R1, 'user_pdN1'), (R2, 'user_pdN3'), (R1, 'user_pdN2'), (R2, 'user_pdN4')]):
            checked(r)
    confere(f"(select count(*) from public.premiado_indicacoes where estado='valendo')=4 and {tem(R1, 'indicou')}=10 and {tem(R2, 'indicou')}=10", 'registros cruzados')
    zerar()

    # 10. Quem indicou apaga a conta enquanto o amigo confirma: as duas coisas acontecem
    conta('user_pdA9', 30)
    checked(sql(com_codigo('user_pdA9')))
    indicar('user_pdA9', 'user_pdA1')
    confirma = confirmar('user_pdA1', 31)
    juntos("delete from public.perfis where id='user_pdA9'", f"select pg_sleep(0.05); {confirma}")
    confere("not exists (select 1 from public.perfis where id='user_pdA9') and (select whatsapp_verificado_em is not null from public.perfis where id='user_pdA1')", 'apagar e confirmar juntos')
    juntos(registrar(R1, 'user_pdA1'))
    confere(f"{situacao('user_pdA1')}='valendo' and {tem('user_pdA1', 'indicado')}=2", 'apagar e confirmar juntos: o amigo ganha')
    zerar()

    # 11. O amigo apaga a conta enquanto o site registra a indicação: não há o que registrar, e não é erro
    conta('user_pdA1')
    r = juntos("delete from public.perfis where id='user_pdA1'", f"select pg_sleep(0.1); {registrar(R1, 'user_pdA1')}")
    assert respostas(r[1:]) == ['invalida'], r[1].stdout
    zerar()

    # 12. A conta está sendo apagada pelo site, e o perfil fica (pagamento ou prova): quem já tinha lido que ela podia
    #     espera a vez e confere de novo. Nenhuma indicação nem código novo fica ligado a ela, e nada vira erro
    def apagando(pessoa, revoga=True):
        return ((f"select public.revogar_conta_definitivamente('{pessoa}'); " if revoga else '') +
                f"select public.premiado_apagar_conta('{pessoa}'); update public.perfis set nome='Conta excluída',whatsapp=null,whatsapp_verificado_em=null where id='{pessoa}'")

    def sem_vinculo(pessoa, caso):
        confere(f"not exists (select 1 from public.premiado_indicacoes where '{pessoa}' in (indicador_id, indicado_id)) "
                f"and not exists (select 1 from public.premiado_codigos where usuario_id='{pessoa}')", caso)
        checked(sql(f"delete from public.contas_revogadas where usuario_id='{pessoa}';"))
        zerar()
    for revoga in (True, False):      # sem revogar: o código que sumiu já basta
        conta('user_pdA8', 32)
        checked(sql(com_codigo('user_pdA8')))
        conta('user_pdA1')
        r = juntos(apagando('user_pdA8', revoga), f"select pg_sleep(0.1); {registrar('user_pdA8', 'user_pdA1')}")
        assert respostas(r[1:]) == ['invalida'], r[1].stdout
        sem_vinculo('user_pdA8', 'quem indicou está sendo apagado')
    conta('user_pdA8', 33)
    r = juntos(apagando('user_pdA8'), f"select pg_sleep(0.1); {registrar(R1, 'user_pdA8')}")
    assert respostas(r[1:]) == ['invalida'], r[1].stdout
    sem_vinculo('user_pdA8', 'o amigo está sendo apagado')
    conta('user_pdA8', 34)
    juntos(apagando('user_pdA8'), "select pg_sleep(0.1); select public.premiado_marcar_origem('user_pdA8','aparelho-8','203.0.113.80')")
    sem_vinculo('user_pdA8', 'código novo de quem está sendo apagado')

    checked(sql("""delete from public.premiado_edicoes; delete from public.perfis where id like 'user_pd%';
      delete from public.microrregioes where slug='premiado-corrida';"""))
    ajuste('ligado', 'false')


def verificar_ligar(sql, checked):
    """Ligar o programa enquanto contas confirmam o WhatsApp: nenhum número confirmado fica sem registro."""
    juntos, confere, ajuste = ferramentas(sql, checked)
    ligar = "update public.configuracoes set valor='true' where chave='premiado.ligado' and microrregiao_id is null"

    def zap(n):
        return f'55899999{45000 + n:05d}'

    def confirmar(n):
        return f"update public.perfis set whatsapp='{zap(n)}',whatsapp_verificado_em=clock_timestamp() where id='user_peA{n}'"

    def guardado(n):
        return f"exists (select 1 from public.premiado_telefones where resumo=public.premiado_resumo_telefone('{zap(n)}'))"

    def desligar():
        checked(sql("""delete from public.configuracoes where chave='premiado.ligado' and microrregiao_id is not null;
          update public.configuracoes set valor='false' where chave='premiado.ligado' and microrregiao_id is null; delete from public.premiado_telefones;"""))

    checked(sql("""insert into public.microrregioes(slug,nome) values ('premiado-liga-a','Região de teste A'),('premiado-liga-b','Região de teste B');
      insert into public.perfis(id,microrregiao_id,nome,cidade,criado_em) select 'user_peA'||n,m.id,'Pessoa que confirma','Corrente',now()-interval '1 day'
        from public.microrregioes m, generate_series(1,9) n where m.slug='corrente-pi'; delete from public.premiado_falhas;"""))
    desligar()

    # 1. A confirmação já começou e ainda não gravou: ligar espera por ela e a carrega
    juntos(f"{confirmar(1)}; select pg_sleep(0.6)", f"select pg_sleep(0.3); {ligar}")
    confere(guardado(1), 'confirmou antes, ligou junto')
    desligar()

    # 2. Ligar já começou: a confirmação espera a carga acabar e registra o próprio número, sem falha
    juntos(f"{ligar}; select pg_sleep(0.6)", f"select pg_sleep(0.3); {confirmar(2)}")
    confere(f"{guardado(2)} and {guardado(1)}", 'ligou antes, confirmou junto')
    desligar()

    # 3. Muitas confirmações no mesmo instante em que se liga: todas registradas, seja qual for a ordem
    with ThreadPoolExecutor(max_workers=7) as pool:
        for r in pool.map(lambda c: sql(f'begin; {c}; commit;'), [confirmar(3), confirmar(4), confirmar(5), ligar, confirmar(6), confirmar(7), confirmar(8)]):
            checked(r)
    confere(' and '.join(guardado(n) for n in range(1, 9)), 'todos juntos')
    desligar()

    # 4. Dois administradores ligam duas regiões juntos: as duas ligam, e a carga sai uma vez para cada número
    juntos(*[f"insert into public.configuracoes(chave,microrregiao_id,valor,grupo,publico) select 'premiado.ligado',id,'true','premiado',true from public.microrregioes where slug='premiado-liga-{x}'" for x in 'ab'])
    confere("(select count(*) from public.configuracoes where chave='premiado.ligado' and valor='true')=2", 'duas regiões juntas: as duas ligadas')
    confere(' and '.join(guardado(n) for n in range(1, 9)), 'duas regiões juntas: números guardados')
    confere("(select count(*) from public.premiado_falhas)=0", 'nenhuma falha anotada')
    desligar()

    # 5. Uma gravação demorada em perfis: ligar desiste em 3 segundos, diz por que e continua desligado
    with ThreadPoolExecutor(max_workers=2) as pool:
        presa = pool.submit(sql, f"begin; {confirmar(9)}; select pg_sleep(4.5); commit;")
        tentou = pool.submit(sql, f"select pg_sleep(0.3); {ligar};").result()
        checked(presa.result())
    assert tentou.returncode and 'O Mercado Premiado não foi ligado' in tentou.stderr, tentou.stderr
    confere("not exists (select 1 from public.configuracoes where chave='premiado.ligado' and valor='true') and (select count(*) from public.premiado_telefones)=0", 'desistiu: desligado e sem números')
    checked(sql(f'{ligar};'))
    confere(guardado(9), 'tentar de novo liga')
    desligar()

    checked(sql("delete from public.perfis where id like 'user_pe%'; delete from public.microrregioes where slug like 'premiado-liga-%';"))


def verificar_sorteio(sql, checked):
    """Sorteio: confirmar ao mesmo tempo que outro toque, uma correção, um bloqueio e a exclusão da conta que ganharia; e
    digitar ao mesmo tempo que a busca da rotina, nas duas ordens.
    Devolve os segundos para confirmar com 5 mil avisos. O corte dos avisos em 5 segundos é conferido no 944."""
    juntos, confere, ajuste = ferramentas(sql, checked)
    ADM, ED = 'user_peAdmin', '94490000-0000-4000-a000-000000000001'

    def como(comando):
        return f"set local request.jwt.claim.role='authenticated'; set local request.jwt.claim.sub='{ADM}'; {comando}"

    def visto(numero):
        return f"jsonb_build_object('numero','{numero}','concurso',6200,'data',current_date-10)"

    def confirmar(numero, resultado):
        return como(f"select public.admin_premiado_confirmar('{ED}','{numero}',{visto(resultado)})")

    def digitar(numero, viu):
        return como(f"select public.admin_premiado_digitar_resultado('{ED}',6200,current_date-10,'{numero}',{viu})")

    def bloquear(pessoa):
        return como(f"select public.admin_bloquear_usuario('{pessoa}',true,'Teste do sorteio')")

    def transacao(comando, espera=0.5):
        return f"begin; {comando}; select pg_sleep({espera}); commit;"

    def abrir():
        checked(sql(f"""delete from public.notificacoes where usuario_id like 'user_pe%'; delete from public.contas_bloqueadas where usuario_id like 'user_pe%';
          delete from public.contas_revogadas where usuario_id like 'user_pe%';
          insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em,e_admin)
            select x.id,m.id,'Pessoa Sorteada','Corrente',x.zap,now(),x.id='{ADM}' from public.microrregioes m,
              (values ('{ADM}','5589999944901'),('user_peA','5589999944902'),('user_peB','5589999944903')) x(id,zap) where m.slug='corrente-pi' on conflict (id) do nothing;
          delete from public.premiado_numeros; delete from public.premiado_edicoes;
          insert into public.premiado_edicoes(id,microrregiao_id,sabado,abre_em,fecha_em,numero_loteria,concurso,extracao_em)
            select '{ED}',id,current_date-10,now()-interval '40 days',now()-interval '10 days','50000',6200,current_date-10 from public.microrregioes where slug='corrente-pi';
          insert into public.premiado_numeros(edicao_id,numero,usuario_id,acao,origem) values ('{ED}','50001','user_peA','captura','a'),('{ED}','40000','user_peB','captura','b');"""))

    def atras(primeiro, segundo):
        """O segundo comando chega enquanto o primeiro ainda não gravou."""
        with ThreadPoolExecutor(max_workers=2) as pool:
            a = pool.submit(sql, transacao(primeiro))
            time.sleep(0.2)
            b = pool.submit(sql, f"begin; {segundo}; commit;")
            return a.result(), b.result()

    ajuste('ligado', 'true')

    # Dois toques em "Confirmar": um sorteio, um registro e um aviso por pessoa
    abrir()
    juntos(*[confirmar('50001', '50000')] * 3)
    confere(f"(select status='confirmada' and numero_ganhador='50001' and ganhador_id='user_peA' from public.premiado_edicoes where id='{ED}') "
            "and (select count(*)=2 and count(distinct usuario_id)=2 from public.notificacoes where usuario_id like 'user_pe%') "
            f"and (select count(*)=1 from public.logs_atividade where registro_id='{ED}')", 'três toques, uma confirmação')

    # A correção entrou primeiro: a tela velha não confirma
    abrir()
    a, b = atras(digitar('40001', visto('50000')), confirmar('50001', '50000'))
    checked(a)
    assert b.returncode and 'O resultado mudou' in b.stderr, b.stderr
    confere(f"(select status='aberta' and numero_loteria='40001' and numero_ganhador is null from public.premiado_edicoes where id='{ED}')", 'correção antes da confirmação')

    # A confirmação entrou primeiro: a correção chega tarde
    abrir()
    a, b = atras(confirmar('50001', '50000'), digitar('40001', visto('50000')))
    checked(a)
    assert b.returncode and 'não muda mais' in b.stderr, b.stderr
    confere(f"(select status='confirmada' and numero_loteria='50000' and numero_ganhador='50001' from public.premiado_edicoes where id='{ED}')", 'confirmação antes da correção')

    # Quem digita gravou primeiro: a rotina que chega atrás não muda nada. Fica um resultado inteiro, nunca uma mistura
    abrir()
    checked(sql(f"update public.premiado_edicoes set numero_loteria=null,concurso=null,extracao_em=null where id='{ED}';"))
    a, b = atras(digitar('11111', 'null'),
                 f"select public.premiado_guardar_resultado('{ED}',6201,current_date-9,'22222')")
    checked(a); checked(b)
    confere(f"(select numero_loteria='11111' and concurso=6200 and extracao_em=current_date-10 and resultado_digitado_por='{ADM}' from public.premiado_edicoes where id='{ED}')", 'rotina atrás de quem digita')

    # A rotina gravou primeiro: quem digitava numa tela sem resultado é recusado e confere antes de corrigir
    abrir()
    checked(sql(f"update public.premiado_edicoes set numero_loteria=null,concurso=null,extracao_em=null where id='{ED}';"))
    a, b = atras(f"select public.premiado_guardar_resultado('{ED}',6201,current_date-9,'22222')", digitar('11111', 'null'))
    checked(a)
    assert b.returncode and 'O resultado mudou' in b.stderr, b.stderr
    confere(f"(select numero_loteria='22222' and concurso=6201 and resultado_digitado_por is null from public.premiado_edicoes where id='{ED}')", 'quem digita atrás da rotina')

    # O bloqueio da conta que ganharia entrou primeiro: a confirmação espera por ele e recusa, e a tela nova traz o próximo
    abrir()
    a, b = atras(bloquear('user_peA'), confirmar('50001', '50000'))
    checked(a)
    assert b.returncode and 'O resultado mudou' in b.stderr, b.stderr
    confere(f"(select status='aberta' and ganhador_id is null from public.premiado_edicoes where id='{ED}') and not exists(select 1 from public.notificacoes where usuario_id like 'user_pe%')", 'bloqueio antes da confirmação')
    checked(sql(f"begin; {confirmar('40000', '50000')}; commit;"))
    confere(f"(select status='confirmada' and ganhador_id='user_peB' from public.premiado_edicoes where id='{ED}')", 'o próximo depois do bloqueio')

    # A confirmação entrou primeiro: o bloqueio vem depois e o sorteio fica como foi confirmado
    abrir()
    a, b = atras(confirmar('50001', '50000'), bloquear('user_peA'))
    checked(a); checked(b)
    confere(f"(select status='confirmada' and ganhador_id='user_peA' and numero_ganhador='50001' from public.premiado_edicoes where id='{ED}') "
            "and exists(select 1 from public.contas_bloqueadas where usuario_id='user_peA')", 'bloqueio depois da confirmação')

    # A conta que ganharia está sendo apagada
    abrir()
    a, b = atras("delete from public.perfis where id='user_peA'", confirmar('50001', '50000'))
    checked(a)
    assert b.returncode and 'O resultado mudou' in b.stderr, b.stderr
    confere(f"(select status='aberta' and numero_ganhador is null from public.premiado_edicoes where id='{ED}')", 'conta apagada antes da confirmação')

    # 5 mil pessoas concorrendo: a confirmação cabe no prazo do banco (8 segundos para quem usa o site)
    abrir()
    checked(sql(f"""set session_replication_role=replica;
      insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
        select 'user_peM'||g,m.id,'Participante','Corrente','55899'||(10000000+g),now() from public.microrregioes m, generate_series(1,5000) g where m.slug='corrente-pi';
      insert into public.premiado_numeros(edicao_id,numero,usuario_id,acao,origem)
        select '{ED}',lpad((g*6+30000)::text,5,'0'),'user_peM'||g,'captura','m' from generate_series(1,5000) g where (g*6+30000) not in (40000,50001);
      set session_replication_role=origin;
      analyze public.perfis; analyze public.premiado_numeros;"""))
    inicio = time.monotonic()
    checked(sql(f"begin; set local statement_timeout='8s'; {confirmar('50001', '50000')}; commit;"))
    demorou = time.monotonic() - inicio
    confere(f"(select total_numeros=(select count(*) from public.premiado_numeros) and ganhador_id='user_peA' from public.premiado_edicoes where id='{ED}') "
            "and (select count(*) from public.notificacoes where usuario_id like 'user_pe%')=(select count(distinct usuario_id) from public.premiado_numeros)", 'todos avisados')

    checked(sql("""delete from public.notificacoes where usuario_id like 'user_pe%'; delete from public.premiado_numeros; delete from public.premiado_edicoes;
      delete from public.contas_bloqueadas where usuario_id like 'user_pe%'; delete from public.contas_revogadas where usuario_id like 'user_pe%';
      delete from public.perfis where id like 'user_pe%';"""))
    ajuste('ligado', 'false')
    return demorou


def verificar_lembrete(sql, checked):
    """Lembrete: duas rotinas juntas e dois aparelhos ligados juntos."""
    juntos, confere, ajuste = ferramentas(sql, checked)
    QUANDO = "'2031-03-10 09:30-03'"   # segunda-feira

    def endereco(n):
        return f'https://web.push.apple.com/corrida{n}'

    def salvar(n):
        return f"""set local role authenticated; set local request.jwt.claim.role='authenticated';
          set local request.jwt.claim.sub='user_plcA'; select public.premiado_salvar_aparelho('{endereco(n)}')"""

    def pegar(limite):
        return f"select 'aparelho:'||endpoint from public.premiado_lembretes_pegar_em({QUANDO},{limite})"

    def enviados(resultados):
        return sorted(linha.split('aparelho:')[1].strip() for r in resultados for linha in r.stdout.splitlines() if 'aparelho:' in linha)

    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select x.id,m.id,'Pessoa Lembrada','Corrente',x.zap,now() from public.microrregioes m,
        (values ('user_plcA','5589999945901'),('user_plcB','5589999945902')) x(id,zap) where m.slug='corrente-pi';"""))
    ajuste('ligado', 'true')
    ajuste('dias_captura', '[1,5]')

    # Com 4 guardados, dois novos ao mesmo tempo: ficam 5, e os dois novos entram
    checked(sql("""insert into public.premiado_aparelhos(usuario_id,endpoint,criado_em)
      select 'user_plcA','https://web.push.apple.com/corrida'||g,now()-make_interval(days=>10-g) from generate_series(1,4) g;"""))
    juntos(salvar(5), salvar(6))
    confere("(select string_agg(right(endpoint,1),'' order by endpoint)='23456' from public.premiado_aparelhos)", 'dois aparelhos ligados juntos')

    # A conta está sendo apagada pelo site enquanto a pessoa liga o lembrete: o aparelho não fica guardado
    checked(sql("""insert into public.perfis(id,microrregiao_id,nome,cidade,whatsapp,whatsapp_verificado_em)
      select 'user_plcC',id,'Pessoa Lembrada','Corrente','5589999945903',now() from public.microrregioes where slug='corrente-pi';"""))
    with ThreadPoolExecutor(max_workers=2) as pool:
        apaga = pool.submit(sql, """begin; select public.revogar_conta_definitivamente('user_plcC'); select public.premiado_apagar_conta('user_plcC'); select pg_sleep(0.3); commit;""")
        liga = pool.submit(sql, f"begin; select pg_sleep(0.1); {salvar(8).replace('user_plcA', 'user_plcC')}; commit;").result()
        checked(apaga.result())
    assert liga.returncode != 0 and 'não participa do Mercado Premiado' in liga.stderr, liga.stderr
    confere("not exists (select 1 from public.premiado_aparelhos where usuario_id='user_plcC')", 'aparelho de conta apagada')
    checked(sql("delete from public.perfis where id='user_plcC'; delete from public.contas_revogadas where usuario_id='user_plcC';"))

    # Duas rotinas juntas: cada aparelho sai uma vez só
    checked(sql(f"insert into public.premiado_aparelhos(usuario_id,endpoint) values ('user_plcB','{endereco(7)}');"))
    todos = [endereco(n) for n in range(2, 8)]
    assert enviados(juntos(pegar(200), pegar(200))) == todos, 'duas rotinas juntas: aparelho repetido ou esquecido'
    assert enviados(juntos(pegar(200), pegar(200))) == [], 'segunda rodada do dia'
    checked(sql("update public.premiado_aparelhos set ultimo_envio=null;"))
    metades = juntos(pegar(3), pegar(3))
    assert enviados(metades) == todos and all(len(enviados([m])) == 3 for m in metades), 'em partes, ao mesmo tempo'

    # O sino feito por duas rotinas juntas: um por pessoa
    juntos(f"select public.premiado_lembrar_sino_em({QUANDO})", f"select public.premiado_lembrar_sino_em({QUANDO})")
    confere("(select count(*)=2 and count(distinct usuario_id)=2 from public.notificacoes where tipo='premiado_lembrete' and usuario_id like 'user_plc%')", 'um lembrete por pessoa no sino')

    checked(sql("""delete from public.notificacoes where tipo='premiado_lembrete'; delete from public.perfis where id like 'user_plc%';"""))
    confere("not exists (select 1 from public.premiado_aparelhos)", 'aparelho sem dono')
    ajuste('ligado', 'false')
