# Trecho da política de privacidade: Mercado Premiado (rascunho, não publicado)

## Antes de publicar (esta parte não vai ao ar)

- Não é uma política nova. São frases para juntar à política que estiver no ar, cada uma no item indicado (numeração da v10, `privacidade-v10.md`).
- Publicar em `/admin/textos`, aba Termos e privacidade, **depois** do site novo no ar e **antes** de ligar o Mercado Premiado.
- Só fatos do que o sistema guarda hoje, conferidos no código em 01/01/2027. Se o código mudar, conferir de novo.

## Item 2. Que dados usamos

Acrescentar à lista:

- **Mercado Premiado:** os números da sorte que você ganhou, a ação que deu cada um (pegar o número do dia, indicar, publicar, criar loja, pedir no Radar, vender), a data e se o número vale, está em análise ou foi cancelado.
- **Indicação de amigos:** o código do seu link, quantas vezes o link foi aberto, quem você indicou, quem indicou você e a situação de cada indicação.
- **Aparelho e internet, para conferir indicações:** um código sorteado que identifica o navegador e o endereço IP de quem compartilha o link. Eles são comparados com os do amigo que se cadastra. Guardamos só o último aparelho e o último IP de quem compartilha. Do amigo, guardamos só o resultado da comparação.
- **WhatsApp já usado:** um código feito a partir do número confirmado (não o número), a data da confirmação e a data em que ele rendeu uma indicação. Quando o Mercado Premiado é ligado, isso é feito também para os números que já estavam confirmados no site.
- **Lembrete no celular ou computador:** se você ligar, o endereço de notificação que o navegador cria para aquele aparelho. São até 5 aparelhos por pessoa.
- **Quem ganhou:** primeiro nome, cidade, número, se o prêmio foi entregue e, só com autorização, a foto.
- **Falhas:** quando um número não pôde ser dado, a ação, a data, a conta e o erro do sistema.

## Item 3. Para que usamos

Acrescentar:

- **Mercado Premiado:** dar os números, fazer o sorteio, avisar e entregar o prêmio.
- **Indicações falsas:** comparar o aparelho, a internet e o WhatsApp para achar a mesma pessoa com duas contas. Aparelho ou internet iguais não recusam a indicação: ela vai para uma pessoa da equipe conferir. Já um WhatsApp que rendeu indicação em outra conta não rende de novo.
- **Lembrete:** avisar nos dias de pegar número. Você liga em Meus números e desliga lá ou em Minha conta > Notificações.

## Item 4. O que fica público

Acrescentar:

- No Mercado Premiado, a página do sorteio mostra o primeiro nome, a cidade e o número de quem ganhou. A foto só aparece se a pessoa autorizar. A página também mostra os 10 números mais próximos do resultado, sem dizer de quem são.
- Seu amigo não vê seus números, e você não vê os dele. A equipe vê o nome de quem indicou e de quem foi indicado quando confere uma indicação, e vê o contato de quem ganhou para entregar o prêmio.

## Item 5. Com quem dividimos

Acrescentar à lista:

- **Lembrete no aparelho:** para o aviso chegar, usamos o serviço de notificação do seu navegador: Google (Chrome e outros), Mozilla (Firefox), Microsoft (Edge e Windows) ou Apple (Safari). Enviamos só um sinal vazio para o endereço do aparelho, sem seu nome, sem seus números e sem texto. Ao receber o sinal, o aparelho busca o texto do lembrete no próprio Mercado da Região.
- **Resultado do sorteio:** o site lê o resultado da Loteria Federal na página da Caixa. Nenhum dado seu vai para a Caixa.

## Item 6. Por quanto tempo guardamos

Acrescentar:

- Números da sorte, indicações e código do link: enquanto sua conta existir.
- Aparelho com lembrete: até você desligar, excluir a conta ou o serviço de notificação avisar que aquele endereço não existe mais. Depois de 5 envios seguidos com erro, ele também sai.
- Falhas do Mercado Premiado: 90 dias. A limpeza é diária.
- Resultado dos sorteios (primeiro nome, cidade e número de quem ganhou): o site não apaga sozinho.

Depois do parágrafo sobre excluir a conta:

- No Mercado Premiado, ao excluir a conta, apagamos o código do link, com o aparelho e o IP guardados, e os aparelhos com lembrete. Os números e as indicações continuam na lista, sem ligação com você, e deixam de concorrer. Se você já ganhou um sorteio, o primeiro nome, a cidade e o número continuam publicados; a foto sai.
- O código feito a partir do seu WhatsApp **fica guardado** depois de excluir a conta, sem nome e sem ligação com ela. Ele impede que a mesma pessoa apague e refaça a conta para ganhar números de indicação outra vez.

## Item 7. Seus direitos

Acrescentar à parte de "Baixar meus dados":

- O arquivo traz do Mercado Premiado: o código do seu link e quantas vezes ele foi aberto, seus números, as indicações que você fez (sem dizer quem é o amigo), se você entrou pelo link de alguém (sem dizer de quem), os sorteios que você ganhou e quantos aparelhos têm lembrete, com a data. Não traz o aparelho e o IP guardados para comparar, o motivo de uma análise nem o endereço de notificação.

## Item 10. Cookies

Acrescentar depois dos cookies necessários:

- O Mercado Premiado usa dois cookies. Nenhum deles serve para propaganda:
  - `mdr_indicacao`: guarda o código de quem indicou você, por até 30 dias. Sai antes, quando o cadastro termina.
  - `mdr_aparelho`: um código sorteado que identifica o navegador, por até 1 ano. Serve só para achar indicação feita no mesmo aparelho.

## Onde conferir cada fato no código

| Assunto | Arquivo |
|---|---|
| Cookies, aparelho e IP | `src/lib/premiado/indicacao.ts` |
| Números | `supabase/migrations/20270102010000_premiado_base.sql` |
| Indicações e WhatsApp já usado | `supabase/migrations/20270102030000_premiado_indicacao.sql` |
| Ganhador e foto | `supabase/migrations/20270102050000_premiado_sorteio.sql` |
| Lembrete | `supabase/migrations/20270102060000_premiado_avisos.sql`, `src/lib/premiado/push.ts` |
| Baixar, excluir e 90 dias | `supabase/migrations/20270102070000_premiado_dados_pessoa.sql` |
