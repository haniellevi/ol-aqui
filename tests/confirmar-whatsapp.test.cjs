const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { carregar } = require('./carregar.cjs');
const { mascaraCelular, telefoneComercialDigitado } = carregar('src/lib/formato.ts');

test('máscara acompanha a digitação e aceita colagem nacional ou com +55', () => {
  for (const [entrada, esperado] of [
    ['', ''], ['8', '(8'], ['89', '(89'], ['899', '(89) 9'],
    ['8999999', '(89) 99999'], ['89999990', '(89) 99999-0'],
    ['89999990000', '(89) 99999-0000'],
    ['+55 (89) 99999-0000', '(89) 99999-0000'],
    ['5589999990000', '(89) 99999-0000'],
    ['55999990000', '(55) 99999-0000'],
    ['+55 (55) 99999-0000', '(55) 99999-0000'],
  ]) assert.equal(mascaraCelular(entrada), esperado, entrada);
});

test('máscara preserva excesso e código estrangeiro para não criar outro celular válido', () => {
  for (const [entrada, digitos] of [
    ['899999900001', '899999900001'], ['8999999000012', '8999999000012'],
    ['+55899999900001', '899999900001'],
    ['(55) 99999-00012', '559999900012'], ['(55) 99999-000123', '5599999000123'],
    ['55) 99999-000123', '5599999000123'],
  ]) {
    const resultado = mascaraCelular(entrada);
    assert.equal(resultado.replace(/\D/g, ''), digitos, entrada);
    assert.doesNotMatch(resultado, /^\([1-9][0-9]\) 9[0-9]{4}-[0-9]{4}$/, entrada);
  }
  assert.equal(mascaraCelular('+1 89999990000'), '+1 89999990000');
});

test('contatos comerciais mantêm fixo e celular, sem converter número estrangeiro ou DDD 55 excedente', () => {
  for (const [entrada, formatado, gravado] of [
    ['558933330000', '(89) 3333-0000', '558933330000'],
    ['+55 (55) 3333-0000', '(55) 3333-0000', '555533330000'],
    ['5533330000', '(55) 3333-0000', '555533330000'],
    ['+55 (55) 99999-0000', '(55) 99999-0000', '5555999990000'],
  ]) {
    const numero = mascaraCelular(entrada, true);
    assert.equal(numero, formatado);
    assert.equal(telefoneComercialDigitado(numero), gravado);
    assert.equal(telefoneComercialDigitado(entrada), gravado);
  }
  for (const entrada of ['+1 2999999999', '+55 3333-0000', '+55 99999-0000', '(55) 99999-000123']) {
    assert.equal(telefoneComercialDigitado(entrada), null, entrada);
    assert.equal(telefoneComercialDigitado(mascaraCelular(entrada, true)), null, entrada);
  }
});

function encontrar(no, predicado) {
  if (!React.isValidElement(no)) return null;
  if (predicado(no)) return no;
  for (const filho of React.Children.toArray(no.props.children)) {
    const achado = encontrar(filho, predicado);
    if (achado) return achado;
  }
  return null;
}

// Reexecuta o componente com estado persistente; serviços, CAPTCHA e DOM são fronteiras simuladas.
function formulario(numero = '', envio = {}, respostas = []) {
  const celulas = [], chamadas = [], conferencias = [], tarefas = [];
  let indice = 0, arvore;
  const estado = inicial => {
    const i = indice++;
    if (!Object.hasOwn(celulas, i)) celulas[i] = typeof inicial === 'function' ? inicial() : inicial;
    return [celulas[i], valor => { celulas[i] = typeof valor === 'function' ? valor(celulas[i]) : valor; }];
  };
  const { ConfirmarWhatsapp } = carregar('src/components/conta/confirmar-whatsapp.tsx', {
    react: {
      ...React, useState: estado, useRef: inicial => estado(() => ({ current: inicial }))[0],
      useEffect() {}, useCallback: fn => fn,
      useTransition: () => [false, fn => { tarefas.push(Promise.resolve().then(fn)); }],
    },
    'next/script': { default: 'script' },
    '@/components/ui/campo': { Campo: 'campo' },
    '@/components/ui/botao': { Botao: 'botao' },
    '@/app/confirmar-celular/actions': {
      solicitarCodigo: async (...args) => { chamadas.push(args); return Array.isArray(envio) ? envio.shift() : envio; },
      confirmarCodigo: async (...args) => { conferencias.push(args); return respostas.shift(); },
    },
  });
  const render = () => { indice = 0; arvore = ConfirmarWhatsapp({ conta: 'user_teste', siteKey: 'teste', destino: '/', entrar: '/entrar?redirect_url=%2Fconfirmar-celular', numero }); };
  const campo = (nome = 'whatsapp') => encontrar(arvore, no => no.props.name === nome)?.props;
  const botao = () => encontrar(arvore, no => no.type === 'botao' && no.props.type === 'submit').props;
  const acao = rotulo => encontrar(arvore, no => no.type === 'botao' && no.props.children === rotulo)?.props;
  const verificacao = () => encontrar(arvore, no => typeof no.props.onToken === 'function');
  render();
  return {
    chamadas, conferencias, campo, botao, acao, verificacao,
    captcha() { verificacao().props.onToken('captcha-valido'); render(); },
    codigo(value) { campo('codigo').onChange({ target: { value } }); render(); },
    corrigir() { acao('Corrigir número').onClick(); render(); },
    blur() { campo().onBlur(); render(); },
    async enviar(reenvio = false) {
      let prevenido = false;
      encontrar(arvore, no => no.type === 'form' && (!reenvio || encontrar(no, filho => filho.props.children === 'Solicitar novo código')))
        .props.onSubmit({ preventDefault() { prevenido = true; } });
      assert.equal(prevenido, true);
      await Promise.all(tarefas.splice(0));
      render();
    },
    mudar(value, selectionStart = value.length, inputType = 'insertText') {
      let selecao;
      const input = { value, selectionStart, setSelectionRange: (inicio, fim) => { selecao = [inicio, fim]; } };
      const antigos = ['document', 'requestAnimationFrame'].map(nome => [nome, Object.getOwnPropertyDescriptor(globalThis, nome)]);
      Object.defineProperty(globalThis, 'document', { configurable: true, value: { activeElement: input } });
      Object.defineProperty(globalThis, 'requestAnimationFrame', { configurable: true, value: callback => { callback(); return 1; } });
      try { campo().onChange({ currentTarget: input, nativeEvent: { inputType } }); render(); }
      finally {
        for (const [nome, descriptor] of antigos) {
          if (descriptor) Object.defineProperty(globalThis, nome, descriptor); else delete globalThis[nome];
        }
      }
      return selecao;
    },
  };
}

test('número salvo aparece formatado e só solicita código após CAPTCHA', async () => {
  const f = formulario('5555999990000');
  assert.equal(f.campo().value, '(55) 99999-0000');
  assert.equal(f.campo().prefixo, '+55');
  assert.equal(f.botao().disabled, true);
  await f.enviar();
  assert.equal(f.chamadas.length, 0);
  f.captcha();
  assert.equal(f.botao().disabled, false);
  await f.enviar();
  assert.deepEqual(f.chamadas, [['(55) 99999-0000', 'captcha-valido', 'user_teste']]);
});

test('número incompleto, fixo, excessivo ou estrangeiro nunca chama o envio, mesmo por submit direto', async () => {
  for (const entrada of ['89', '8933334444', '8999999000012', '+55899999900001', '+1 89999990000', '(55) 99999-00012', '(55) 99999-000123']) {
    const f = formulario();
    f.mudar(entrada, entrada.length, 'insertFromPaste');
    f.captcha();
    assert.equal(f.campo().erro, undefined, entrada);
    assert.equal(f.botao().disabled, true, entrada);
    f.blur();
    assert.match(f.campo().erro, /DDD e os 9 dígitos/, entrada);
    await f.enviar();
    assert.equal(f.chamadas.length, 0, entrada);
  }
});

test('colagem com +55 corrige erro anterior e envia o número nacional completo', async () => {
  const f = formulario();
  f.blur();
  f.captcha();
  f.mudar('+55 (89) 99999-0000', 18, 'insertFromPaste');
  assert.equal(f.campo().value, '(89) 99999-0000');
  assert.equal(f.campo().erro, undefined);
  assert.equal(f.botao().disabled, false);
  await f.enviar();
  assert.deepEqual(f.chamadas, [['(89) 99999-0000', 'captcha-valido', 'user_teste']]);
});

test('edição no meio mantém o cursor, e apagar separadores remove o dígito vizinho', () => {
  const f = formulario('5589999990000');
  assert.deepEqual(f.mudar('(89) 99199-0000', 8), [8, 8]);
  assert.equal(f.campo().value, '(89) 99199-0000');

  const backspace = formulario('5589999990000');
  assert.deepEqual(backspace.mudar('(89) 999990000', 10, 'deleteContentBackward'), [9, 9]);
  assert.equal(backspace.campo().value, '(89) 99990-000');

  const apagar = formulario('5589999990000');
  assert.deepEqual(apagar.mudar('(89) 999990000', 10, 'deleteContentForward'), [10, 10]);
  assert.equal(apagar.campo().value, '(89) 99999-000');
});

test('confirmação prioriza o código e só permite continuar após resposta positiva', async () => {
  const f = formulario('5589999990000', { desafio:'pedido', aguardar:60 }, [{erro:'Confira o código.'}, {confirmado:true}]);
  assert.equal(f.botao().tamanho, 'acao');
  f.captcha();
  await f.enviar();
  assert.equal(f.campo(), undefined);
  assert.equal(f.verificacao(), null);
  assert.equal(f.acao('Novo envio em 60s').disabled, true);
  assert.equal(f.campo('codigo').autoComplete, 'one-time-code');
  assert.equal(f.campo('codigo').inputMode, 'numeric');
  assert.equal(f.botao().tamanho, 'acao');
  f.codigo('12x3');
  assert.equal(f.campo('codigo').value, '123');
  assert.equal(f.botao().disabled, true);
  await f.enviar();
  assert.deepEqual(f.conferencias, []);
  f.codigo('012345');
  await f.enviar();
  assert.equal(f.acao('Continuar'), undefined);
  assert.equal(f.campo('codigo').value, '012345');
  f.codigo('123456');
  await f.enviar();
  assert.deepEqual(f.conferencias, [['pedido', '012345'], ['pedido', '123456']]);
  assert.equal(f.acao('Continuar').href, '/');
  assert.equal(f.acao('Continuar').tamanho, 'acao');
  assert.equal(f.campo('codigo'), undefined);
  assert.equal(f.chamadas.length, 1);
});

test('corrigir o número mantém o intervalo de reenvio e descarta o código digitado', async () => {
  const f = formulario('5589999990000', {desafio:'pedido', aguardar:60});
  f.captcha();
  await f.enviar();
  f.codigo('123456');
  f.corrigir();
  assert.equal(f.campo('codigo'), undefined);
  assert.equal(f.campo().value, '(89) 99999-0000');
  assert.equal(f.verificacao(), null);
  f.mudar('(89) 99999-0001');
  assert.equal(f.acao('Novo envio em 60s').disabled, true);
  await f.enviar();
  assert.equal(f.chamadas.length, 1);
  assert.deepEqual(f.conferencias, []);
});

test('colar o código com espaço ou hífen preserva os seis dígitos, inclusive o zero inicial', async () => {
  const f = formulario('5589999990000', { desafio: 'pedido' });
  f.captcha();
  await f.enviar();
  for (const texto of ['012 345', '012-345', ' 012345 ']) {
    f.codigo(texto.slice(0, f.campo('codigo').maxLength));
    assert.equal(f.campo('codigo').value, '012345');
    assert.equal(f.botao().disabled, false);
  }
});

test('sessão encerrada ao enviar ou conferir mostra novo login e não mantém o formulário ativo', async () => {
  const expirou = { erro: 'Entre de novo.', sessaoExpirada: true };
  for (const conferir of [false, true]) {
    const f = formulario('5589999990000', conferir ? { desafio: 'pedido' } : expirou, [expirou]);
    f.captcha();
    await f.enviar();
    if (conferir) {
      f.codigo('012345');
      await f.enviar();
    }
    assert.equal(f.acao('Entrar novamente')?.href, '/entrar?redirect_url=%2Fconfirmar-celular');
    assert.equal(f.campo('codigo'), undefined);
    assert.equal(f.campo(), undefined);
    assert.equal(f.acao('Continuar'), undefined);
    assert.equal(f.verificacao(), null);
  }
});

test('novo login volta ao celular com o aviso de vínculo e o destino original, sem incluir o número', async () => {
  const numero = '5589999990000';
  const destino = '/radar/pedir?q=Mesa&cidade=Teste#detalhes';
  const { default: pagina } = carregar('src/app/confirmar-celular/page.tsx', { 'next/navigation': {},
    '@/lib/conta-exclusao': { contaEmExclusao: async () => false },
    '@clerk/nextjs': { SignOutButton: 'sair' },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_ficticio' }) },
    '@/lib/perfil': { garantirPerfil: async () => {} },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ perfil: { whatsapp: numero } }) },
    '@/lib/whatsapp/servico': { configuracaoWhatsapp: () => ({ siteKey: 'teste' }) },
    '@/lib/telefone-regiao': { dddDoPerfil: async () => null },
    '@/lib/dados/paginas': { contatoEquipe: async () => ({ whatsapp: null, email: null, texto: null }) },
    '@/components/conta/confirmar-whatsapp': { ConfirmarWhatsapp: 'confirmar' },
  });
  const tela = await pagina({ searchParams: Promise.resolve({ destino, aviso: 'numero_vinculado' }) });
  const { entrar, conta } = encontrar(tela, no => no.type === 'confirmar').props;
  assert.equal(conta, 'user_ficticio');
  const login = new URL(entrar, 'https://teste.invalid');
  assert.equal(login.pathname, '/entrar');
  assert.equal(entrar.includes(numero), false);
  const retorno = new URL(login.searchParams.get('redirect_url'), login.origin);
  assert.equal(retorno.pathname, '/confirmar-celular');
  assert.equal(retorno.searchParams.get('destino'), destino);
  assert.equal(retorno.searchParams.get('aviso'), 'numero_vinculado');
});

test('falha no reenvio só retira o código anterior se o banco já cancelou o desafio', async () => {
  for (const encerrado of [true, false]) {
    const f = formulario('5589999990000', [
      { desafio: 'anterior' },
      { erro: 'Falha no reenvio', encerrado, aguardar: 60 },
    ]);
    f.captcha();
    await f.enviar();
    f.codigo('123456');
    f.captcha();
    await f.enviar(true);
    assert.equal(f.chamadas.length, 2);
    assert.equal(f.acao('Novo envio em 60s').disabled, true);
    if (encerrado) {
      assert.equal(f.campo('codigo'), undefined);
      assert.equal(f.campo().value, '(89) 99999-0000');
    } else {
      assert.equal(f.campo('codigo').value, '123456');
    }
    assert.equal(f.conferencias.length, 0);
  }
});

test('código encerrado devolve o número para revisão sem reutilizar a verificação anterior', async () => {
  const f = formulario('5589999990000', {desafio:'pedido'}, [{encerrado:true, erro:'Código expirado.'}]);
  f.captcha();
  await f.enviar();
  f.codigo('123456');
  await f.enviar();
  assert.equal(f.campo('codigo'), undefined);
  assert.equal(f.campo().value, '(89) 99999-0000');
  assert.equal(f.acao('Continuar'), undefined);
  assert.equal(f.botao().disabled, true);
  await f.enviar();
  assert.equal(f.chamadas.length, 1);
  f.captcha();
  assert.equal(f.botao().disabled, false);
});
