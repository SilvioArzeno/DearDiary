/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session, fullText, joinText, wordCount } from '../src/voice/join.ts';

test('joinText appends and removes repeated words at the join', () => {
  assert.equal(joinText('', 'hola'), 'hola');
  assert.equal(joinText('el 26 dentista', 'a las tres'), 'el 26 dentista a las tres');
  assert.equal(joinText('el 26 dentista a las', 'a las tres'), 'el 26 dentista a las tres');
  assert.equal(joinText('comprar pan', 'Comprar pan'), 'comprar pan', 'a full repeat is dropped');
  assert.equal(joinText('pagar la luz', 'la luz y el agua'), 'pagar la luz y el agua');
  assert.equal(joinText('voy a', 'a la iglesia'), 'voy a a la iglesia', 'a one-letter word is not treated as overlap');
  assert.equal(joinText('pago apartamento.', 'apartamento el 28'), 'pago apartamento. el 28');
  assert.equal(joinText('Punta Cana', 'Cana el 28'), 'Punta Cana Cana el 28', 'short single words are kept: losing a word is worse');
});

test('Android session: finals are segments, partials cover the current one', () => {
  const s = new Session('android');
  s.result('el 26', false);
  s.result('el 26 dentista', false);
  s.result('el 26 dentista', true);
  s.result('a las', false);
  assert.equal(s.text(), 'el 26 dentista a las');
  s.result('dentista a las tres', true); // device repeats the previous words
  assert.equal(s.text(), 'el 26 dentista a las tres');
});

test('iOS session: each result is the whole session', () => {
  const s = new Session('ios');
  s.result('el 26', false);
  s.result('el 26 dentista a las tres', false);
  s.result('el 26 dentista a las tres', true);
  assert.equal(s.text(), 'el 26 dentista a las tres');
});

test('restarts keep earlier words', () => {
  const s = new Session('ios');
  s.result('27 ir al banco', false);
  assert.equal(fullText('26 dentista a las tres', s), '26 dentista a las tres 27 ir al banco');
  assert.equal(fullText('  hola ', null), 'hola');
  assert.equal(wordCount('¿Qué tengo mañana?'), 3);
});
