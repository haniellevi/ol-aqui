"""Mercado Premiado: toques e aprovações ao mesmo tempo, em conexões do banco descartável."""
from concurrent.futures import ThreadPoolExecutor

A, B = 'user_pcA', 'user_pcB'


def verificar_premiado(sql, checked):
    def juntos(*comandos):
        """Cada comando na sua transação, todas ao mesmo tempo. Nenhuma ação principal pode falhar."""
        with ThreadPoolExecutor(max_workers=len(comandos)) as pool:
            resultados = list(pool.map(lambda c: sql(f"begin; {c}; select pg_sleep(0.2); commit;"), comandos))
        for resultado in resultados:
            checked(resultado)
        return resultados

    def confere(condicao, caso):
        checked(sql(f"do $$ begin assert ({condicao}), '{caso}'; end $$;"))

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

    def ajuste(nome, valor):
        checked(sql(f"update public.configuracoes set valor='{valor}' where chave='premiado.{nome}' and microrregiao_id is null;"))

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
