const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

test('o provedor carrega a interface necessária para entrar e editar o perfil', () => {
  const ClerkProvider = () => null;
  const { default: Layout } = carregar('src/app/layout.tsx', { 'next/navigation': {},
    'next/font/google': { Figtree: () => ({ variable: 'figtree' }) },
    '@clerk/nextjs': { ClerkProvider },
    '@clerk/localizations': { ptBR: {} },
    '@/lib/formato': { SITE: 'https://example.org' },
    '@/components/paginas/aviso-sem-internet': { AvisoSemInternet: () => null },
    '@/components/paginas/rastreio-visitas': { RastreioVisitas: () => null },
    './globals.css': {},
  });
  const provedor = Layout({ children: null });
  assert.equal(provedor.type, ClerkProvider);
  assert.notEqual(provedor.props.prefetchUI, false);
});
