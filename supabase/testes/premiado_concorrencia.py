"""Mercado Premiado: toques e aprovações ao mesmo tempo, em conexões do banco descartável."""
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


# Contas que já existiam quando a migração da indicação chegou (o teste 942 confere o registro dos números).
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
        checked(sql(f"begin; set local request.jwt.claim.role='authenticated'; set local request.jwt.claim.sub='{quem}'; select public.premiado_meu_codigo(); commit;"))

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
    checked(sql("begin; set local request.jwt.claim.role='authenticated'; set local request.jwt.claim.sub='user_pdA9'; select public.premiado_meu_codigo(); commit;"))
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

    checked(sql("""delete from public.premiado_edicoes; delete from public.perfis where id like 'user_pd%';
      delete from public.microrregioes where slug='premiado-corrida';"""))
    ajuste('ligado', 'false')
