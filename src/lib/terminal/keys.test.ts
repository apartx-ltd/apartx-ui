import { describe, expect, it } from 'vitest';
import { applyCtrl, keySequence } from './keys';

describe('keySequence', () => {
  it.each([
    ['up', false, false, '\x1b[A'],
    ['down', false, false, '\x1b[B'],
    ['right', false, false, '\x1b[C'],
    ['left', false, false, '\x1b[D'],
    ['up', false, true, '\x1bOA'],
    ['left', true, false, '\x1b[1;5D'],
    ['left', true, true, '\x1b[1;5D'],
    ['esc', false, false, '\x1b'],
    ['esc', true, true, '\x1b'],
    ['tab', false, false, '\t'],
    ['tab', true, false, '\t'],
  ] as const)('%s ctrl=%s app=%s', (key, ctrl, appCursor, out) => {
    expect(keySequence(key, { ctrl, appCursor })).toBe(out);
  });
});

describe('applyCtrl', () => {
  it.each([
    ['c', '\x03'],
    ['C', '\x03'],
    ['z', '\x1a'],
    ['@', '\x00'],
    ['[', '\x1b'],
    ['_', '\x1f'],
    ['?', '\x7f'],
    [' ', '\x00'],
    ['1', '1'],
    ['`', '`'],
    ['{', '{'],
    ['\r', '\r'],
    ['я', 'я'],
    ['ls', 'ls'],
    ['', ''],
  ])('Ctrl + %j', (a, b) => {
    expect(applyCtrl(a)).toBe(b);
  });
});
