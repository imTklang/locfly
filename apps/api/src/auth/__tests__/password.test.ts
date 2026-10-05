import { describe, it, expect } from 'vitest';
import bcrypt from 'bcrypt';
import { hashPassword, needsRehash, passwordProblem, verifyDummy, verifyPassword } from '../password';

describe('hash de senha', () => {
  it('scrypt: verifica a senha certa e rejeita a errada; hashes diferem (salt)', async () => {
    const a = await hashPassword('uma-senha-bem-longa');
    const b = await hashPassword('uma-senha-bem-longa');
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword('uma-senha-bem-longa', a)).toBe(true);
    expect(await verifyPassword('outra-senha', a)).toBe(false);
  });

  it('sem limite de 72 bytes do bcrypt: senhas longas que só diferem no fim são distintas', async () => {
    const base = 'x'.repeat(100);
    const h = await hashPassword(base + 'A');
    expect(await verifyPassword(base + 'A', h)).toBe(true);
    expect(await verifyPassword(base + 'B', h)).toBe(false);
  });

  it('aceita hash bcrypt legado e pede atualização; scrypt atual não precisa', async () => {
    const legacy = await bcrypt.hash('senha-antiga-123', 4);
    expect(await verifyPassword('senha-antiga-123', legacy)).toBe(true);
    expect(await verifyPassword('errada', legacy)).toBe(false);
    expect(needsRehash(legacy)).toBe(true);
    expect(needsRehash(await hashPassword('qualquer-coisa-123'))).toBe(false);
  });

  it('formatos desconhecidos/corrompidos nunca verificam', async () => {
    expect(await verifyPassword('x', 'texto-qualquer')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$32768$8$1')).toBe(false);
  });

  it('verifyDummy executa sem erro (equaliza o tempo de login de e-mail inexistente)', async () => {
    await expect(verifyDummy('qualquer')).resolves.toBeUndefined();
  });
});

describe('política de senha', () => {
  it.each([
    ['curta', 'abc123', /pelo menos 8/],
    ['comum', 'password1', /muito comum/],
    ['comum (caixa)', 'PASSWORD1', /muito comum/],
    ['repetitiva', 'aaaaaaaaaaaa', /repetitiva/],
    ['longa demais', 'x'.repeat(129) + 'y', /no máximo 128/],
  ])('rejeita senha %s', (_n, pw, re) => expect(passwordProblem(pw)).toMatch(re));

  it('rejeita senha que contém o próprio e-mail', () => {
    expect(passwordProblem('enzogabriel2026', 'enzogabriel@x.com')).toMatch(/e-mail/);
    expect(passwordProblem('outra-coisa-9x', 'enzogabriel@x.com')).toBeNull();
  });

  it('aceita senha razoável', () => {
    expect(passwordProblem('cavalo-bateria-grampo')).toBeNull();
    expect(passwordProblem('Tr0ub4dor&3')).toBeNull();
  });
});
