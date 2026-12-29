-- Visitante sem login volta a receber as configurações PÚBLICAS do painel.
-- A 20261126010000 tirou config_publica do anon: cada visita recusada virava o aviso "leitura_banco"
-- na tela Hoje, e o visitante via o padrão do código em vez do valor do painel.
-- A função só devolve linha marcada como pública (as mesmas que a política "config leitura publica"
-- já deixa ler na tabela). config() continua fechada. Pode rodar de novo.
grant execute on function public.config_publica(text, uuid, jsonb) to anon;
