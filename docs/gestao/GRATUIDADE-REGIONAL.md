# Gratuidade de lojas por região

O administrador principal escolhe o plano, a região e as datas em **Planos > Gratuidade**. Cada região tem uma configuração independente. A campanha vale para lojas ativas daquela região, inclusive as que entrarem depois. A cidade selecionada na busca não muda o benefício.

## Antes de anunciar

1. Confira as cidades da região no painel. Se a campanha for para Corrente, verifique se as demais cidades abrangidas também devem participar.
2. Selecione o plano completo com Radar. Confira os limites cadastrados. O Radar mantém a verificação da loja para enviar propostas, salvo cortesias já vigentes.
3. Escolha o início e o último dia grátis. **Usar 90 dias** inclui o dia de início. O horário de referência é o de Fortaleza. Quem entrar no último dia só terá aquele dia de campanha.
4. Confira o resumo antes de confirmar. Salvar substitui o período anterior da região. Mover o início de uma campanha em vigor para o futuro interrompe o acesso gratuito até a nova data.
5. No dia de início, confira **Planos** com a região selecionada e **Meu plano** com uma loja de teste da região. Compare com uma loja fora dela. Divulgue o nome do plano e as datas exatas apenas depois dessa conferência.

## O que acontece com os pagamentos

O benefício dispensa cupom e bloqueia novas assinaturas durante a vigência. Os destaques avulsos continuam pagos. Contratos, cupons e testes seguem seus próprios prazos, sem soma de dias ou extensão. A campanha não cancela nem reembolsa cobranças emitidas. Em caso de tentativa de pagamento sem confirmação, confira a situação antes de descartar o pedido.

No fim do período ou ao pausar, a loja volta aos direitos da conta sem cobrança automática. Anúncios que excederem o limite poderão ser pausados. Avise os lojistas do prazo na divulgação e retire a oferta de todos os canais no encerramento.

## Publicação técnica

Aplique a migração `20261222142000_gratuidade_regional.sql` antes de publicar o código que consulta a campanha. A migração começa sem ofertas configuradas. Em caso de problema após uma ativação, retire a divulgação, confira os limites e pause a campanha pelo painel antes de reverter a aplicação. Preserve os registros de auditoria e os pagamentos.
