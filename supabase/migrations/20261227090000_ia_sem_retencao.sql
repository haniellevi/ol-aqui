-- IA sem retenção (Etapa 1, tarefa 5): a chave que manda a Lia pedir ao OpenRouter só provedor
-- Ordem de subida: a última desta etapa; não depende de outra migração desta etapa.
-- que não guarda a conversa nem a usa para treinar. Nasce LIGADA (conserto de privacidade).
-- Só o servidor lê a chave (src/lib/aki/motor.ts). Não muda preço, teto, função nem política.
-- Repetível: "on conflict do nothing" não mexe em valor que o dono já tenha mudado.

insert into public.configuracoes (chave, valor, grupo, publico, descricao) values
  ('robo.exigir_sem_retencao', 'true'::jsonb, 'ia', false,
   'Lia: pedir ao OpenRouter só provedor que não guarda a conversa nem a usa para treinar')
on conflict do nothing;
