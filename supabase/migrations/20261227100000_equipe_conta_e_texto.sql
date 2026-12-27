-- Etapa 1 · consertos da revisão independente do banco (27/12/2026).
-- 1. admin_lixeira_conta (excluir e restaurar): conta da equipe ou administrador só pelo administrador principal (banco-02).
-- 2. admin_salvar_usuario: cadastro de conta da equipe ou administrador só pelo próprio dono da conta ou pelo principal (banco-04).
--    A própria pessoa segue editando o próprio cadastro.
-- 3. admin_lixeira_loja: loja de dono da equipe só pelo administrador principal (mesmo critério de 1).
-- 4. compliance_buscar: a conta apagada aparece como 'Usuário excluído em ...' (e não mais 'Conta apagada').
-- Como recriar: as funções antigas partem da definição atual do banco (pg_get_functiondef). Só o trecho
-- de checagem é trocado, com a mesma técnica de guarda da 20261227060000: se o trecho não aparece exatamente
-- uma vez, a migração para e avisa. Se já foi trocada, não mexe. Os grants ficam como estão.
-- Ordem de subida: depois de 20261227020000 (conta_da_equipe, que as checagens usam) e de 20261227060000.
-- Não depende das migrações 20261227070000 em diante. Rodar de novo não duplica nada.

do $$
begin
  if to_regprocedure('public.conta_da_equipe(text)') is null or to_regprocedure('public.e_super_admin(text)') is null
     or to_regprocedure('public.admin_lixeira_conta(text,boolean,text)') is null
     or to_regprocedure('public.admin_salvar_usuario(text,timestamp with time zone,jsonb,text)') is null
     or to_regprocedure('public.admin_lixeira_loja(uuid,boolean,text)') is null
     or to_regprocedure('public.compliance_buscar(uuid,text,text,text[])') is null then
    raise exception 'Falta função de conta ou de compliance. Aplique as migrações anteriores antes desta.';
  end if;
end $$;

do $migracao$
declare
  alvo record;
  def text;
  n integer;
begin
  for alvo in
    select * from (values
      ('admin_lixeira_conta',
       $a$if p_id = public.usuario_id() then raise exception 'Você não pode excluir a própria conta por aqui.'$a$,
       $a$if public.conta_da_equipe(p_id) and not public.e_super_admin() then raise exception 'Só o administrador principal mexe no acesso de quem é da equipe.' using errcode = '42501'; end if;
   if p_id = public.usuario_id() then raise exception 'Você não pode excluir a própria conta por aqui.'$a$),
      ('admin_salvar_usuario',
       $a$if jsonb_typeof(p_dados) is distinct from 'object' or exists$a$,
       $a$if p_id is distinct from public.usuario_id() and public.conta_da_equipe(p_id) and not public.e_super_admin() then raise exception 'Só o administrador principal mexe no cadastro de quem é da equipe.' using errcode = '42501'; end if;
   if jsonb_typeof(p_dados) is distinct from 'object' or exists$a$),
      ('admin_lixeira_loja',
       $a$if not exists(select 1 from public.vitrines_lojas where id = p_loja) then$a$,
       $a$if exists(select 1 from public.vitrines_lojas v where v.id = p_loja and public.conta_da_equipe(v.dono_id)) and not public.e_super_admin() then raise exception 'Só o administrador principal mexe na loja de quem é da equipe.' using errcode = '42501'; end if;
   if not exists(select 1 from public.vitrines_lojas where id = p_loja) then$a$),
      ('compliance_buscar',
       $a$'Conta apagada'$a$,
       $a$'Usuário excluído'$a$)
    ) as v(nome, antigo, novo)
  loop
    select pg_get_functiondef(p.oid) into strict def
      from pg_proc p
      join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = alvo.nome;

    if position(alvo.novo in def) > 0 then
      null; -- já trocada em aplicação anterior
    else
      n := (length(def) - length(replace(def, alvo.antigo, ''))) / length(alvo.antigo);
      if n = 1 then
        execute replace(def, alvo.antigo, alvo.novo);
      else
        raise exception 'Confira a definição de % antes de aplicar a checagem de equipe.', alvo.nome;
      end if;
    end if;
  end loop;
end
$migracao$;
