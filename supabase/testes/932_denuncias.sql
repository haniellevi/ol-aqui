\set ON_ERROR_STOP on
\set QUIET on
begin;
create or replace function pg_temp.confere(ok boolean, caso text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FALHOU: %',caso; end if; end $$;
create or replace function pg_temp.recusa(comando text, codigo text, trecho text) returns void language plpgsql as $$
begin execute comando; raise exception 'Aceitou comando proibido: %',comando;
exception when others then if sqlstate<>codigo or position(trecho in sqlerrm)=0 then raise; end if; end $$;

-- Dados fictícios (prefixo den): dono do anúncio, duas pessoas com WhatsApp confirmado e duas sem.
select id as reg from microrregioes where slug='corrente-pi' \gset
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,cidade) values
 ('user_denDono',:'reg','Dono do anúncio de teste','5589999932001',now(),'Corrente'),
 ('user_denOutro',:'reg','Outra pessoa de teste','5589999932002',now(),'Corrente'),
 ('user_denTerceiro',:'reg','Terceira pessoa de teste','5589999932003',now(),'Corrente'),
 ('user_denSemZap',:'reg','Conta sem WhatsApp de teste',null,null,'Corrente'),
 ('user_denSemZap2',:'reg','Outra conta sem WhatsApp de teste',null,null,'Corrente');
insert into vitrines_lojas (dono_id,microrregiao_id,slug,nome,cidade,whatsapp,tipo,plano,plano_expira_em) values
 ('user_denDono',:'reg','den-dono-teste','Loja de denúncia teste','Corrente','5589999932001','loja','full',now()+interval '30 days');
select id as vit from vitrines_lojas where dono_id='user_denDono' \gset
select id as cat from categorias where slug='sofas-e-poltronas' \gset
insert into anuncios (id,vitrine_id,categoria_id,titulo,cidade,preco_centavos,atributos,fotos,status) values
 ('31000000-0000-4000-a000-000000000001',:'vit',:'cat','Sofá de teste para denúncia','Corrente',10000,'{"estado":"novo"}',
  array['https://abc.supabase.co/storage/v1/object/public/anuncios/user_denDono/x/1.webp'],'ativo');

-- 1. A chave do WhatsApp nasce desligada (regra nova para as pessoas)
select pg_temp.confere((select valor = 'false'::jsonb from configuracoes where chave='denuncia.exigir_whatsapp' and microrregiao_id is null),'chave nasce desligada');

-- 2. O dono não denuncia o próprio anúncio, mesmo com WhatsApp confirmado (defeito: vale já)
set local role authenticated;
set local request.jwt.claim.role='authenticated';
set local request.jwt.claim.sub='user_denDono';
select pg_temp.recusa($q$insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denDono','golpe')$q$,'42501','próprio anúncio');

-- 2b. O ajudante aceito da loja também não denuncia anúncio dela
reset role;
insert into perfis (id,microrregiao_id,nome,whatsapp,whatsapp_verificado_em,cidade) values
 ('user_denAjuda',:'reg','Ajudante de teste','5589999932004',now(),'Corrente');
insert into convites_gerente_loja(vitrine_id,token_hash,telefone_hash,final_telefone,aceito_por,aceito_em)
  values(:'vit','\x31'::bytea,'\x32'::bytea,'2004','user_denAjuda',now());
set local role authenticated;
set local request.jwt.claim.sub='user_denAjuda';
select pg_temp.recusa($q$insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denAjuda','golpe')$q$,'42501','próprio anúncio');

-- 3. Com a chave desligada, quem não confirmou o WhatsApp ainda denuncia; quem confirmou também
set local request.jwt.claim.sub='user_denSemZap';
insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denSemZap','falso');
set local request.jwt.claim.sub='user_denOutro';
insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denOutro','golpe');
reset role;
select pg_temp.confere((select count(*) from denuncias where alvo_id='31000000-0000-4000-a000-000000000001' and denunciante_id in ('user_denSemZap','user_denOutro'))=2,'chave desligada deixa denunciar sem WhatsApp');

-- 4. Liga a chave no painel: quem não confirmou o WhatsApp não denuncia; quem confirmou, sim
update configuracoes set valor='true'::jsonb where chave='denuncia.exigir_whatsapp' and microrregiao_id is null;
set local role authenticated;
set local request.jwt.claim.sub='user_denSemZap2';
select pg_temp.recusa($q$insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denSemZap2','golpe')$q$,'42501','Confirme seu WhatsApp');
set local request.jwt.claim.sub='user_denTerceiro';
insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denTerceiro','golpe');
reset role;
select pg_temp.confere((select count(*) from denuncias where alvo_id='31000000-0000-4000-a000-000000000001' and denunciante_id='user_denSemZap2')=0,'chave ligada recusa sem WhatsApp');

-- 5. Denúncia do sistema (sem sessão de usuário, como a limpeza e os testes antigos) não é travada
set local role service_role;
set local request.jwt.claim.role='service_role';
set local request.jwt.claim.sub='';
insert into denuncias (alvo_tipo,alvo_id,denunciante_id,motivo) values ('anuncio','31000000-0000-4000-a000-000000000001','user_denSemZap2','outro');
reset role;
select pg_temp.confere(true,'sistema segue sem trava');
rollback;
