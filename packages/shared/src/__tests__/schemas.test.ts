import { describe, it, expect } from 'vitest';

import {
  CreateTransactionSchema,
  LoginSchema,
  RegisterSchema,
  CreateHouseholdSchema,
  JoinHouseholdSchema,
} from '../schemas';

describe('CreateTransactionSchema', () => {
  const validTransaction = {
    tipo: 'egreso' as const,
    monto: 1500,
    moneda: 'ARS' as const,
    categoria_id: '550e8400-e29b-41d4-a716-446655440000',
    payment_method_id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
    fecha: '2026-04-25',
    es_recurrente: false,
    es_compartida: false,
  };

  it('valida transacción correcta', () => {
    expect(CreateTransactionSchema.safeParse(validTransaction).success).toBe(true);
  });

  it('rechaza movimientos sin método de pago', () => {
    const { payment_method_id: _omit, ...sinMetodo } = validTransaction;
    const result = CreateTransactionSchema.safeParse(sinMetodo);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.errors[0]?.message).toBe('Elegí un método de pago');
  });

  it('rechaza método de pago null', () => {
    expect(CreateTransactionSchema.safeParse({ ...validTransaction, payment_method_id: null }).success).toBe(false);
  });

  it('rechaza monto negativo', () => {
    expect(CreateTransactionSchema.safeParse({ ...validTransaction, monto: -100 }).success).toBe(false);
  });

  it('rechaza monto cero', () => {
    expect(CreateTransactionSchema.safeParse({ ...validTransaction, monto: 0 }).success).toBe(false);
  });

  it('rechaza fecha con formato incorrecto', () => {
    expect(CreateTransactionSchema.safeParse({ ...validTransaction, fecha: '25/04/2026' }).success).toBe(false);
  });

  it('requiere recurrencia_config si es_recurrente es true', () => {
    expect(
      CreateTransactionSchema.safeParse({ ...validTransaction, es_recurrente: true }).success
    ).toBe(false);
  });

  it('requiere household_id si es_compartida es true', () => {
    expect(
      CreateTransactionSchema.safeParse({ ...validTransaction, es_compartida: true }).success
    ).toBe(false);
  });
});

describe('LoginSchema', () => {
  it('valida credenciales correctas', () => {
    expect(LoginSchema.safeParse({ email: 'test@test.com', password: '12345678' }).success).toBe(true);
  });

  it('rechaza email inválido', () => {
    expect(LoginSchema.safeParse({ email: 'no-es-email', password: '12345678' }).success).toBe(false);
  });
});

describe('RegisterSchema', () => {
  it('rechaza contraseña corta', () => {
    expect(
      RegisterSchema.safeParse({ email: 'a@b.com', password: '123', nombre: 'Test' }).success
    ).toBe(false);
  });
});

describe('JoinHouseholdSchema', () => {
  it('valida código de 6 dígitos', () => {
    expect(JoinHouseholdSchema.safeParse({ codigo_invitacion: '123456' }).success).toBe(true);
  });

  it('rechaza código de menos de 6 dígitos', () => {
    expect(JoinHouseholdSchema.safeParse({ codigo_invitacion: '12345' }).success).toBe(false);
  });

  it('rechaza código con letras', () => {
    expect(JoinHouseholdSchema.safeParse({ codigo_invitacion: '1234ab' }).success).toBe(false);
  });
});
