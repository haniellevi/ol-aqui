const { test } = require("node:test");
const assert = require("node:assert/strict");
const { carregar } = require("./carregar.cjs");
const id = "60000000-0000-4000-a000-000000000001";

function simular(estado, status = "PENDING", confirma = true, ref = id) {
  const eventos = [];
  const pg = { id, status:"pendente", valor_centavos:2000, asaas_cobranca_id:"pay_teste" };
  const db = {
    rpc: async (nome, args) => {
      eventos.push(nome);
      if (nome === "preparar_descarte_pagamento") {
        assert.deepEqual(args, { p_id:id, p_usuario:"dono" });
        return { data:estado };
      }
      assert.equal(nome, "cancelar_pagamento");
      pg.status = "cancelado";
      return {};
    },
    from() {
      return { select(){return this},eq(){return this}, maybeSingle: async()=>({data:pg}) };
    },
  };
  const {descartarPedido} = carregar("src/lib/cobranca-pagamento.ts", {
    "@clerk/nextjs/server":{}, "@/lib/dados/cobranca":{}, "@/lib/supabase/server":{},
    "@/lib/supabase/admin": {supabaseAdmin:()=>db},
    "@/lib/asaas": {
      ambienteAsaas:async()=>"producao",cobrancaNoAmbiente:async()=>true,
      consultarCobranca:async()=>({id:"pay_teste",externalReference:ref,value:20,status}),
      apagarCobranca:async(amb, chave, estrito)=>{assert.equal(estrito,true);eventos.push("DELETE");return confirma},
    },
  });
  return { executar:()=>descartarPedido(id,"dono"), eventos };
}

test("Desistência local ou já concluída não aciona o Asaas",async()=>{
  const r=simular("cancelado"); await r.executar();
  assert.deepEqual(r.eventos,["preparar_descarte_pagamento"]);
});

test("Não descarta cobrança paga, em trânsito, de terceiro ou com referência errada", async()=>{
  for(const r of [simular("indisponivel"),simular("conferindo"),simular("emitido","RECEIVED"),simular("emitido","PENDING",true,"outro")]){
    await assert.rejects(r.executar);
    assert.deepEqual(r.eventos,["preparar_descarte_pagamento"]);
  }
});

test("Só baixa a cobrança após confirmação do Asaas",async()=>{
  const falha=simular("emitido","PENDING",false);
  await assert.rejects(falha.executar);
  assert.deepEqual(falha.eventos,["preparar_descarte_pagamento","DELETE"]);
  const ok=simular("emitido");await ok.executar();
  assert.deepEqual(ok.eventos,["preparar_descarte_pagamento","DELETE","cancelar_pagamento"]);
});

test("Aceite repete uma falha transitória com as mesmas versões e não aprova textos novos", async()=>{
  const chamadas=[];
  let mudou=false;
  const {aceitarTermos}=carregar("src/app/(publico)/termos/actions.ts",{
    "@clerk/nextjs/server":{auth:async()=>({userId:"teste"})},"next/cache":{revalidatePath(){}},
    "@/lib/supabase/server":{createClient:async()=>({rpc:async(nome,args)=>{
      chamadas.push(args);
      if(mudou) return {error:{code:"P0001",message:"Os termos mudaram agora."}};
      return chamadas.length===1?{error:{code:"PGRST003"}}:{error:null};
    }})},
  });
  assert.equal((await aceitarTermos([id], "teste")).ok,true);
  assert.deepEqual(chamadas,[{p_documentos:[id]},{p_documentos:[id]}]);
  mudou=true;
  assert.equal((await aceitarTermos([id], "teste")).mudou,true);
  assert.equal(chamadas.length,3);
});

test("Retomar lê a forma atual e não emite nem troca uma cobrança", async()=>{
  const pg={id, vitrine_id:"v",status:"pendente",forma:"pix",asaas_cobranca_id:"pay_teste",link_pagamento:null};
  const db={from(tabela){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:tabela==="pagamentos"?pg:{dono_id:"dono"}})}}};
  const {cobrarMeuPagamento}=carregar("src/lib/cobranca-pagamento.ts",{
    "@clerk/nextjs/server":{auth:async()=>({userId:"dono"})},
    "@/lib/dados/cobranca":{meuPagamento:async()=>({id,status:"pendente",tipo:"assinatura",forma:"cartao"})},
    "@/lib/supabase/server":{createClient:async()=>({rpc:async()=>({data:null})})},
    "@/lib/supabase/admin":{supabaseAdmin:()=>db},
    "@/lib/asaas":{asaasConfigurado:()=>true,ambienteAsaas:async()=>"producao",cobrancaNoAmbiente:async()=>true,
      qrCodePix:async()=>({payload:"pix_teste"}),criarCobranca:()=>assert.fail("criou"),trocarForma:()=>assert.fail("trocou")},
  });
  const r=await cobrarMeuPagamento(id,null);
  assert.equal(r.cobranca.copiaECola,"pix_teste");
  pg.asaas_cobranca_id=null;
  await assert.rejects(cobrarMeuPagamento(id,null),/Não encontramos/);
});
