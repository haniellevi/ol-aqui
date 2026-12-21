"""Quatro perfis fictícios, aplicação -> PostgREST -> PostgreSQL. Sem portas ou rede externa."""
import os
import secrets
import subprocess
import time
from pathlib import Path
from tempfile import TemporaryDirectory

raiz = Path(__file__).resolve().parents[2]
banco = 'feira-qa-' + secrets.token_hex(5)
api = banco + '-api'


def docker(*args, entrada=None, env=None):
    p = subprocess.run(['docker', *args], input=entrada, text=True, capture_output=True, env=env)
    if p.returncode:
        raise RuntimeError(p.stderr[-1400:] + p.stdout[-300:])
    return p.stdout


def sql(texto, nome='olaki'):
    return docker('exec', '-i', banco, 'psql', '-XqAt', '-h', '/dados', '-U', 'postgres', '-d', nome,
                  '-v', 'ON_ERROR_STOP=1', entrada=texto)


def preparar():
    # A suíte SQL comum cobre o PostgreSQL puro. Aqui conferimos o catálogo real
    # de agendamentos sem deixar o agendador executar tarefas em segundo plano.
    docker('run', '-d', '--rm', '--name', banco, '--network', 'none',
           '--user', 'postgres', '--tmpfs', '/dados:rw,mode=1777', '--entrypoint', 'sh',
           'public.ecr.aws/supabase/postgres:17.11.0.011', '-ec',
           'initdb -D /dados/pg -A trust -E UTF8 --no-locale >/dev/null; '
           'exec postgres -D /dados/pg -k /dados -c shared_preload_libraries=pg_cron,pg_net -c pg_net.database_name=olaki '
           '-c cron.database_name=olaki -c cron.launch_active_jobs=off')
    for _ in range(80):
        if subprocess.run(['docker', 'exec', banco, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'], capture_output=True).returncode == 0:
            break
        time.sleep(.2)
    else:
        raise RuntimeError('PostgreSQL local indisponível: ' + docker('logs', '--tail', '5', banco))
    sql((raiz / 'supabase/testes/00_simula_supabase.sql').read_text(), 'postgres')
    migracoes = sorted((raiz / 'supabase/migrations').glob('*.sql'))
    sql(''.join('begin;\n' + f.read_text() + '\ncommit;\n' for f in migracoes))
    print(f'Banco vazio com {len(migracoes)} migrações aplicadas.', flush=True)
    sql((raiz / 'supabase/testes/310_rotinas_piloto.sql').read_text())
    if sql("select count(*) from cron.job where active").strip() == '0':
        raise RuntimeError('Nenhuma rotina cadastrada')
    print('PASS: agendamentos do Radar, avisos de planos e expiração no pg_cron', flush=True)
    # A simulação dos testes SQL usa variáveis individuais. A API entrega as claims em JSON.
    sql("""
        create or replace function auth.jwt() returns jsonb language sql stable as $f$
          select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $f$;
        create role teste_api noinherit login;
        grant anon, authenticated to teste_api;
        insert into perfis (id, microrregiao_id, nome, cidade, whatsapp, whatsapp_verificado_em)
          select 'user_qa' || chave, r.id, 'Teste ' || chave, 'Corrente', telefone, now()
            from microrregioes r cross join (values
              ('comprador','5589999999001'), ('vendedor','5589999999002'),
              ('gerente','5589999999003'), ('admin','5589999999004')) as p(chave,telefone)
            where r.slug='corrente-pi';
        update perfis set e_admin=true where id='user_qaadmin';
        -- Exercitar a organização da vitrine sem contratar um plano.
        update planos set vitrine_secoes_max=1, vitrine_fixados_max=1 where codigo='teste';
        update configuracoes set valor='true' where chave='conversas.ativa' and microrregiao_id is null;
        update configuracoes set valor='"https://abc.supabase.co"' where chave='fotos.origem' and microrregiao_id is null;
        update configuracoes set valor='["avaliacaolocal"]'
          where chave='moderacao.termos_sensiveis_anuncios' and microrregiao_id is null;
    """)


def testar(pasta):
    segredo = secrets.token_hex(32)
    docker('run', '-d', '--rm', '--name', api, '--network', 'container:' + banco,
           '--user', f'{os.getuid()}:{os.getgid()}', '-v', pasta + ':/local',
           '-e', 'PGRST_JWT_SECRET', '-e', 'PGRST_DB_URI=postgres://teste_api@127.0.0.1:5432/olaki',
           '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', 'PGRST_SERVER_UNIX_SOCKET=/local/api.sock',
           'public.ecr.aws/supabase/postgrest:v16.5', env={**os.environ, 'PGRST_JWT_SECRET': segredo})
    socket = Path(pasta) / 'api.sock'
    for _ in range(60):
        if socket.exists():
            break
        time.sleep(.15)
    else:
        raise RuntimeError('PostgREST local indisponível')
    # Não repassar chaves ou URLs do desenvolvedor. Apenas a sessão efêmera deste ensaio.
    subprocess.run(['node', 'supabase/testes/jornadas.cjs'], cwd=raiz, check=True,
                   env={'PATH': os.environ['PATH'], 'QA_CHAVE': segredo, 'QA_SOCKET': str(socket)})
    if sql('select count(*) from pagamentos;').strip() != '0':
        raise RuntimeError('Cobrança inesperada no banco local')
    print('PASS: nenhum pagamento registrado durante as jornadas', flush=True)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='feira-jornadas-') as local:
        try:
            preparar()
            testar(local)
        finally:
            for nome in [api, banco]:
                subprocess.run(['docker', 'stop', '-t', '1', nome], capture_output=True)
