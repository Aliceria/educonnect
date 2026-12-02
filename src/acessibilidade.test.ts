import test from 'node:test';
import assert from 'node:assert/strict';
import {
  descreverContraste, escalasTexto, mudarContraste, mudarEscala, normalizar, padrao, percentual,
} from '../public/acessibilidade/preferencias.ts';
import { dividirTexto } from '../public/acessibilidade/leitor.ts';

test('preferências salvas inválidas voltam ao padrão', () => {
  assert.deepEqual(normalizar(null), padrao);
  assert.deepEqual(normalizar('lixo'), padrao);
  assert.deepEqual(normalizar({ contraste: 'neon', escala: 7, esquema: 'roxo', leitura: 'sim' }), padrao);
  assert.deepEqual(normalizar({ contraste: 'alto', esquema: 'claro', escala: 1.5, leitura: true }),
    { contraste: 'alto', esquema: 'claro', escala: 1.5, leitura: true });
});

test('sem escolha salva, o pedido de contraste do sistema ativa o contraste reforçado', () => {
  assert.equal(normalizar(null, true).contraste, 'reforcado');
  assert.equal(normalizar({ contraste: 'padrao' }, true).contraste, 'padrao');
});

test('contraste aumenta e diminui em passos, sem passar dos limites', () => {
  assert.equal(mudarContraste('padrao', 1), 'reforcado');
  assert.equal(mudarContraste('reforcado', 1), 'alto');
  assert.equal(mudarContraste('alto', 1), 'alto');
  assert.equal(mudarContraste('alto', -1), 'reforcado');
  assert.equal(mudarContraste('padrao', -1), 'padrao');
  assert.equal(descreverContraste({ ...padrao, contraste: 'alto', esquema: 'claro' }), 'Alto contraste claro');
});

test('tamanho do texto vai de 90% a 200%', () => {
  assert.equal(percentual(escalasTexto[0]), '90%');
  assert.equal(percentual(escalasTexto[escalasTexto.length - 1]), '200%');
  assert.equal(mudarEscala(1, 1), 1.15);
  assert.equal(mudarEscala(2, 1), 2);
  assert.equal(mudarEscala(0.9, -1), 0.9);
  assert.equal(mudarEscala(1.33, 1), 1.15, 'valor desconhecido parte de 100%');
});

test('textos longos são divididos para a síntese de voz sem perder palavras', () => {
  const texto = 'Primeira frase curta. ' + 'palavra '.repeat(80) + 'Fim!';
  const partes = dividirTexto(texto, 100);
  assert.ok(partes.every(p => p.length <= 100));
  assert.equal(partes.join(' ').replace(/\s+/g, ' '), texto.replace(/\s+/g, ' ').trim());
  assert.deepEqual(dividirTexto('   '), []);
});

// Razão de contraste WCAG 2.x entre duas cores hexadecimais.
function luminancia(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const razao = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('cores de texto e de componentes atendem à WCAG AA', () => {
  const texto: [string, string][] = [
    ['#374442', '#f5f6f8'], ['#374442', '#ffffff'], ['#4f615d', '#ffffff'], ['#697673', '#ffffff'],
    ['#286864', '#ffffff'], ['#ffffff', '#286864'], ['#66716e', '#ffffff'], ['#5c6764', '#f2f4f3'],
    ['#3d4846', '#ffffff'], ['#ffffff', '#000000'], ['#d6d6d6', '#000000'], ['#8ff0ff', '#000000'],
    ['#ffe600', '#000000'], ['#000000', '#ffffff'], ['#2b2b2b', '#ffffff'], ['#0000c8', '#ffffff'],
    ['#6a00b8', '#ffffff'],
  ];
  for (const [frente, fundo] of texto)
    assert.ok(razao(frente, fundo) >= 4.5, `${frente} sobre ${fundo}: ${razao(frente, fundo).toFixed(2)}`);
  // Bordas de campos e contorno de foco: mínimo 3:1 (critérios 1.4.11 e 2.4.11).
  for (const [frente, fundo] of [['#7d8c88', '#ffffff'], ['#1d4f4b', '#ffffff'], ['#4f5d59', '#ffffff']])
    assert.ok(razao(frente, fundo) >= 3, `${frente} sobre ${fundo}`);
});
