-- Etapa 1 · guarda de loja de membro da equipe nas outras ações do painel (27/12/2026).
-- Quem é da equipe só é mexido pelo administrador principal. A lixeira de loja (20261227100000)
-- já segue essa regra; aqui entram admin_salvar_loja, admin_arquivar_loja e admin_acao_loja.
-- O suporte não é administrador, mas suspende e reativa loja: a checagem de admin_acao_loja olha o titular
-- direto, sem passar por conta_da_equipe (que só responde a administrador).
-- Em admin_salvar_loja, também não se cria loja para quem é da equipe nem se passa loja para essa conta.
-- Como recriar: as funções partem da definição ATUAL do banco (pg_get_functiondef). Só entra um
-- trecho de checagem, colado junto de um ponto fixo de cada função, que continua lá (o ponto tem de
-- aparecer exatamente uma vez; se não aparece, a migração para e avisa). Se a checagem já está, não mexe.
-- Os grants ficam como estão (CREATE OR REPLACE mantém os privilégios).
-- Ordem de subida: depois de 20261227100000. Não depende das migrações seguintes. Rodar de novo não duplica nada.

do $$
begin
  if to_regprocedure('public.conta_da_equipe(text)') is null or not exists(select 1 from pg_proc where proname = 'e_super_admin')
     or to_regprocedure('public.admin_salvar_loja(uuid,timestamp with time zone,jsonb,text)') is null
     or to_regprocedure('public.admin_arquivar_loja(uuid,boolean,text,timestamp with time zone)') is null
     or to_regprocedure('public.admin_acao_loja(uuid,text,text,integer,text)') is null then
    raise exception 'Falta função de loja ou de equipe. Aplique as migrações anteriores antes desta.';
  end if;
end $$;

do $migracao$
declare
  alvo record;
  def text;
  novo text;
  n integer;
  msg constant text := 'Só o administrador principal mexe na loja de quem é da equipe.';
begin
  for alvo in
    -- funcao | ponto fixo | checagem | antes (true) ou depois (false) do ponto
    select * from (values
      ('admin_salvar_loja',
       $a$if not found then raise exception 'Loja não encontrada.' using errcode='22023'; end if;$a$,
       $a$if public.conta_da_equipe(antigo.dono_id) and not public.e_super_admin() then raise exception '$a$ || msg || $a$' using errcode='42501'; end if;$a$,
       false),
      ('admin_salvar_loja',
       $a$perform 1 from public.perfis where id=novo.dono_id for update;$a$,
       $a$if (p_id is null or novo.dono_id is distinct from antigo.dono_id) and public.conta_da_equipe(novo.dono_id) and not public.e_super_admin() then raise exception '$a$ || msg || $a$' using errcode='42501'; end if;$a$,
       true),
      ('admin_arquivar_loja',
       $a$if not found then raise exception 'Loja não encontrada.' using errcode = '22023'; end if;$a$,
       $a$if public.conta_da_equipe(loja.dono_id) and not public.e_super_admin() then raise exception '$a$ || msg || $a$' using errcode = '42501'; end if;$a$,
       false),
      ('admin_acao_loja',
       $a$perform public.materializar_proximo(p_vitrine);$a$,
       $a$if not public.e_super_admin() and exists(select 1 from public.vitrines_lojas x join public.perfis d on d.id = x.dono_id where x.id = p_vitrine and (d.e_admin or exists(select 1 from public.equipe e where e.usuario_id = d.id and e.ativo))) then raise exception '$a$ || msg || $a$' using errcode = '42501'; end if;$a$,
       true)
    ) as v(nome, ponto, checagem, antes)
  loop
    select pg_get_functiondef(p.oid) into strict def
      from pg_proc p
      join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = alvo.nome;

    if position(alvo.checagem in def) > 0 then
      continue; -- checagem já presente em aplicação anterior
    end if;
    n := (length(def) - length(replace(def, alvo.ponto, ''))) / length(alvo.ponto);
    if n <> 1 then
      raise exception 'Confira a definição de % antes de aplicar a checagem de equipe na loja.', alvo.nome;
    end if;
    novo := case when alvo.antes then alvo.checagem || E'\n  ' || alvo.ponto
                 else alvo.ponto || E'\n  ' || alvo.checagem end;
    execute replace(def, alvo.ponto, novo);
  end loop;
end
$migracao$;

-- As mesmas checagens valem para a gravação direta na tabela (a política de administrador não olha o titular).
-- A própria pessoa, quem ajuda na loja e o administrador principal seguem editando; as funções do painel e o
-- sistema rodam como donos do banco e não passam por aqui. Sem security definer de propósito: current_user
-- precisa ser quem fala pelo site.
create or replace function public.proteger_loja_da_equipe()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' or not public.e_admin() or public.e_super_admin() then return new; end if;
  if (old.dono_id is distinct from public.usuario_id()
        and old.id <> all(coalesce(public.lojas_que_ajudo(), '{}'))
        and public.conta_da_equipe(old.dono_id))
     or (new.dono_id is distinct from old.dono_id and public.conta_da_equipe(new.dono_id)) then
    raise exception 'Só o administrador principal mexe na loja de quem é da equipe.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.proteger_loja_da_equipe() from public, anon, authenticated;
drop trigger if exists aa_proteger_loja_da_equipe on public.vitrines_lojas;
create trigger aa_proteger_loja_da_equipe before update on public.vitrines_lojas
  for each row execute function public.proteger_loja_da_equipe();
