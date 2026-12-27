const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const raiz = path.join(__dirname, '..');
const ler = (arq) => fs.readFileSync(path.join(raiz, arq), 'utf8');
const pagina = ler('src/app/demo/radar/page.tsx');
const demo = ler('src/components/demo/radar/radar-demo.tsx');
const css = ler('src/components/demo/radar/radar-demo.css');
const tokens = ler('src/app/globals.css');

test('página da demonstração: título, descrição e noindex', () => {
  assert.match(pagina, /title:\s*"Demonstração do Radar de Negócios"/);
  assert.match(pagina, /description:\s*"[^"]+"/);
  assert.match(pagina, /robots:\s*\{[^}]*index:\s*false/);
});

test('página da demonstração: h1 e etiqueta Exemplo como conteúdo visível', () => {
  assert.match(pagina, /<h1[\s>]/);
  assert.match(pagina, />\s*Exemplo\s*</);
  assert.match(pagina, /Nomes, preços e números são de exemplo\./);
});

test('página da demonstração não escreve cor solta', () => {
  assert.doesNotMatch(pagina, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(pagina, /\brgba?\(/);
});

test('demonstração usa a fonte da marca, não Poppins', () => {
  assert.doesNotMatch(css, /poppins/i);
  assert.match(css, /--ss-font:\s*var\(--font-figtree\)/);
});

test('demonstração não escreve cor em hexadecimal, rgb, rgba ou hsl', () => {
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(css, /\b(rgba?|hsla?)\(/);
});

test('cada token de cor usado na demonstração existe no tema', () => {
  const usados = new Set([...css.matchAll(/var\(--color-([a-z-]+)\)/g)].map((m) => m[1]));
  assert.ok(usados.size > 0);
  for (const nome of usados) assert.match(tokens, new RegExp(`--color-${nome}:`), `falta --color-${nome}`);
});

test('tamanhos de letra da demonstração ficam na régua (12, 13, 14 ou 16 px)', () => {
  const tamanhos = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
  assert.ok(tamanhos.length > 0);
  for (const t of tamanhos) assert.ok([12, 13, 14, 16].includes(t), `tamanho fora da régua: ${t}px`);
});

test('botão principal tem 48 px e o cartão tem o raio de card', () => {
  assert.match(css, /--ss-button-height:\s*48px/);
  assert.match(css, /border-radius:\s*var\(--radius-card\)/);
});

test('animação toca uma vez e para, sem loop', () => {
  assert.match(demo, /play="once"/);
  assert.doesNotMatch(demo, /play="loop"/);
});

test('vizinho do pedido não usa o laranja principal', () => {
  const vizinho = demo.slice(demo.indexOf('O vizinho'), demo.indexOf('Só barras'));
  assert.match(vizinho, /variant="secondary"/);
  assert.doesNotMatch(vizinho, /variant="primary"/);
});

test('com a folha aberta, o botão do pedido novo deixa de ser laranja (só a folha tem o laranja)', () => {
  assert.match(demo, /variant=\{s\.sheet \? 'secondary' : 'primary'\}/);
  assert.match(demo, /className=\{s\.sheet \? 'ol-cta ol-cta--sec' : 'ol-cta'\}/);
});

test('textos dos botões são os do Radar de verdade', () => {
  assert.doesNotMatch(demo, /Propor Produto/);
  assert.doesNotMatch(demo, /Enviar proposta/);
  assert.match(demo, /Mandar oferta/);
});

test('proposta enviada vira caixa de sucesso, sem botão verde', () => {
  assert.doesNotMatch(demo, /data-sent/);
  assert.doesNotMatch(css, /ol-cta\[data-sent\]/);
  assert.match(demo, /className="ol-status"/);
  assert.match(css, /\.ol-status\s*\{[^}]*var\(--color-sucesso-fundo\)/);
});

test('área da tela fica escondida do leitor de tela e não reage ao toque', () => {
  assert.match(demo, /className="ol-app"\s+aria-hidden/);
  assert.match(css, /\.ol-app\s*\{[^}]*pointer-events:\s*none/);
});

test('o conferidor confere a tela da demonstração e passa sem erro', () => {
  const script = ler('scripts/conferir-design.mjs');
  assert.match(script, /\["src\/components\/demo\/kit\/"/);
  assert.doesNotMatch(script, /\["src\/components\/demo\/",/);
  execFileSync('node', ['scripts/conferir-design.mjs'], { cwd: raiz, stdio: 'pipe' });
});
