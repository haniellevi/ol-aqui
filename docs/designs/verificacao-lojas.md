# Verificação automática de lojas — decisões do produto (12/11/2026)

Decidido com o Raniel em 4 rodadas de perguntas. Vale para o selo de loja verificada (`selo_loja_verificada`),
que hoje é dado só à mão pela equipe. Pessoa física entra no mesmo sistema logo depois (ver "Ordem de entrega").

**Objetivo:** a loja se verifica sozinha, sem esperar a equipe. A IA e regras fixas conferem os dados.
Qualquer dúvida ou problema chama a equipe humana, que decide junto com o parecer da IA.

## Pré-requisito
O PR do Radar v2 (`claude/radar-v2`) entra na main primeiro: este trabalho usa a cortesia do Radar
(`radar_cortesias`, `dar_cortesia_radar`) e o aviso "Verificar minha loja" que já estão lá.

## Quem pode se verificar
- Loja com **CNPJ** ou, desde 24/12/2026, loja de **pessoa física** (ver "Loja de pessoa física", no fim).
- Só com **celular confirmado** (`perfis.whatsapp_verificado_em`), como a pessoa física hoje.
- A pessoa que cadastra **não precisa ser sócia** da empresa.
- O botão **"Verificar minha loja"** (hoje leva para `/minha-conta/loja`) passa a levar para a página nova.

## Página da loja (nova)
- Uma pergunta por tela, Modo fácil (letra 18px, botões de 48px), sem ícone sem texto.
- Passos: 1) número do CNPJ; 2) comprovante de endereço; 3) foto da fachada (opcional, com "Pular");
  4) resumo + aviso de que uma IA confere os documentos + "Enviar para conferência".
- Arquivos: PDF, JPG ou PNG, até 2 MB cada (mesmo limite da pessoa física). Comprovante obrigatório.
- Limite: **3 envios por dia** por loja e **1 pedido pendente** por vez.
- Depois de enviar, a página mostra o estado: "Conferindo…", "Falta algo" (com o motivo e botão para reenviar),
  "Com a equipe" (prazo "até 1 dia útil"), "Verificada" ou "Recusada" (com o motivo em palavras simples).

## O que é conferido (tudo automático)
1. **Receita (BrasilAPI, consulta pública e gratuita):** situação do CNPJ, razão social, nome fantasia,
   endereço, município, sócios, data de abertura.
2. **Comprovante (IA lê a imagem):** nome do titular e endereço. Compara com a razão social e os sócios
   da Receita (nome pode ser da empresa **ou de um sócio**) e com o endereço/cidade do cadastro da loja.
3. **Fachada (IA lê a imagem, se enviada):** é uma fachada de verdade? O nome da loja aparece?
   A fachada nunca derruba o pedido sozinha: foto estranha só chama a equipe.

## Quem decide o quê
| Situação | O que acontece |
|---|---|
| Tudo bate | Selo na hora, sozinho |
| Foto ilegível / arquivo ruim | A IA pede novo envio, com o motivo |
| CNPJ baixado, suspenso ou inapto | Recusa com explicação |
| IA em dúvida | Equipe |
| Nome do comprovante diferente da empresa e dos sócios | Equipe |
| CNPJ já usado em outra loja do site | Equipe |
| Cidade da Receita fora da microrregião do site | Equipe |
| Receita fora do ar | 3 tentativas automáticas em 30 minutos; depois, equipe |
| 3ª recusa no mesmo dia | Equipe fala com a loja |
| Empresa com menos de 90 dias | **Não** chama a equipe (decidido) |

## Equipe
- Cada caso entra numa **fila no painel** (`/admin/lojas`, e como tarefa em `/admin/hoje`) com o parecer da IA:
  o que bateu e o que não bateu.
- **Aviso no WhatsApp** para quem tem o papel suporte (ou administrador) e WhatsApp confirmado,
  **só entre 8h e 20h**; o resto espera até as 8h.
- Meta de resposta: **24 horas**. Passou disso, o aviso volta e o caso fica vermelho no painel.
- A equipe aprova, pede correção ou recusa (mesmo fluxo de `admin_revisar_loja`, com o parecer da IA ao lado).

## Conferir a IA
- Nas **2 primeiras semanas**, a equipe revê **toda** aprovação da IA (o selo já vale).
- Depois, uma amostra de **1 em cada 10**.
- Se a equipe achar erro: tira o selo, chama a loja e anota o motivo (usado para ajustar as regras).

## Depois do selo
- **Todo mês** o sistema reconfere o CNPJ na Receita. Se ficar baixado, suspenso ou inapto:
  o selo sai, a loja e a equipe são avisadas, e a loja pode se verificar de novo.
- Mudar **CNPJ, endereço, cidade ou WhatsApp** refaz a verificação (derruba o selo até passar).
- Mudar **nome ou Instagram** mantém o selo e só põe um aviso na fila da equipe.
- Lojas que já têm o selo dado à mão continuam com ele.

## Privacidade (LGPD)
- O formulário avisa claramente que uma IA confere os documentos.
- O serviço de IA (OpenRouter) é configurado para **não guardar nem treinar** com os arquivos.
- Os arquivos são **apagados na decisão** (aprovada, recusada ou enviada à equipe e decidida), como na pessoa física.
  Fica só o **parecer** (o que bateu e o que não bateu), sem a imagem e sem nome nem endereço copiados do documento.
- **Exceção (ajuste do plano, 12/11):** uma aprovação da IA que cai na revisão da equipe (2 primeiras semanas ou
  amostra de 1 em 10) guarda os arquivos **até a equipe revisar, no máximo 7 dias**; depois são apagados de qualquer jeito.
  Sem isso a equipe não teria como conferir se a IA acertou.
- Os arquivos não vão para o Storage público: ficam no banco só enquanto o pedido está aberto.

## Avisos para a loja
- Estado na página, no sino do site e no **WhatsApp só nos momentos importantes**
  (selo concedido, falta algo, recusa). Sem tarifa por mensagem (usa o número do Evolution que já manda o código de confirmação), mas há risco de a conta ser banida; a chave do WhatsApp começa desligada.

## Ordem de entrega
1. Radar v2 vai primeiro (PR dele). Lojas que **já pagam** e estão sem selo ganham **30 dias de cortesia**
   do Radar automática, para se verificar.
2. Esta verificação é entregue; só então o Radar é aplicado na produção.
3. Antes de aplicar, contar quantas lojas pagas estão sem selo e mostrar o número ao Raniel.
4. Primeiro a loja; a pessoa física entra no mesmo sistema logo depois.

## Fora desta versão
- Selfie do responsável da loja.
- Conferir Instagram, site ou Google Maps da loja.
- A IA pode errar com documento falso bem feito: por isso a revisão por amostra e a reconferência mensal.

## Loja de pessoa física (24/12/2026)

Pedido do Raniel: a loja verificada pode ser de pessoa física, confirmando WhatsApp, e-mail, foto de documento com
foto, data de nascimento e nome completo. O selo é o mesmo "Loja verificada". Quem anuncia sem loja continua na outra
verificação (`/minha-conta/verificacao`), que não mudou.

**O que a pessoa faz** (`/minha-conta/loja/verificar`, botão "Não tenho CNPJ"): 1) nome completo; 2) data de
nascimento; 3) frente do documento (verso opcional, porque no RG o nome e o nascimento ficam atrás); 4) conferir e enviar.

**Regras**
- WhatsApp confirmado no perfil (o banco confere) e e-mail principal confirmado no login (o servidor lê do Clerk, nunca da tela).
- 18 anos ou mais. Mesmos limites do CNPJ: 1 pedido aberto e 3 envios em 24 horas, somando os dois caminhos.
- Loja que já tem CNPJ guardado segue pelo CNPJ.
- **Quem confere é só a equipe.** O documento não vai para a IA nem para serviço de fora. O pedido já nasce na fila da equipe.
- Se o WhatsApp da loja for diferente do confirmado, o pedido não trava: a fila mostra a diferença.
- Documento, nome completo e nascimento são apagados na decisão da equipe e, sem decisão, em no máximo 7 dias
  (rotina de hora em hora). Sem decisão, a loja é avisada para enviar de novo. Pedir a exclusão da conta ou da loja, ou a equipe
  arquivar a loja, apaga tudo na hora.
- O quadro "Revisar dados da loja" do painel não dá o selo a loja sem CNPJ guardado, mesmo que ela nunca tenha pedido
  ou já tenha sido corrigida ou recusada: o selo sai só pela fila, com o documento ou o comprovante do CNPJ (decisão do
  Raniel, 24/12/2026). Loja com CNPJ guardado segue na revisão manual. Quem já tinha o selo não perde, mas, se mudar um
  dado que reabre a verificação, precisa enviar para ganhar de novo.
- A foto é refeita no aparelho antes de sair, para não levar junto o local onde foi tirada (PDF vai como está).
- "Baixar meus dados" inclui os pedidos do selo (sem as imagens).

**Alternativas pensadas**
- Usar a verificação de quem anuncia sem loja: ela não aceita conta de loja e dá outro selo.
- Tabela separada: teria outra fila, outros avisos e outra limpeza de arquivos para manter iguais.
- Escolhida: a mesma tabela e a mesma fila, com a marca `titular = 'pf'`.

**Limites conhecidos**
- Sem selfie, a equipe não tem como saber se o documento é de quem enviou.
- Não guardamos CPF nem número do documento, então não dá para notar o mesmo documento em duas lojas.
- Cópias de segurança do banco podem guardar o documento por mais tempo que os 7 dias, conforme o plano do Supabase.

**Ordem para publicar:** política de privacidade, migração `20261224010000`, e só depois o código. Com o código antes da
migração, a página de verificação, a fila da equipe, a exclusão de conta e "Baixar meus dados" dão erro.
