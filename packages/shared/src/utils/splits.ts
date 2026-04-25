import type { TransactionSplit } from '../types';

type SplitMember = { user_id: string; porcentaje?: number };

export function calculateEqualSplits(
  monto: number,
  members: string[]
): Omit<TransactionSplit, 'id' | 'transaction_id' | 'pagado' | 'fecha_pago'>[] {
  if (members.length === 0) throw new Error('Se requiere al menos un miembro para el split');
  if (monto <= 0) throw new Error('El monto debe ser mayor a cero');

  const porcentaje = 100 / members.length;
  const montoPorMiembro = monto / members.length;
  const montoRedondeado = Math.floor(montoPorMiembro * 100) / 100;

  const splits = members.map((user_id, index) => {
    const isLast = index === members.length - 1;
    const montoFinal = isLast
      ? Math.round((monto - montoRedondeado * (members.length - 1)) * 100) / 100
      : montoRedondeado;

    return {
      user_id,
      monto: montoFinal,
      porcentaje: Math.round(porcentaje * 100) / 100,
    };
  });

  return splits;
}

export function calculateCustomSplits(
  monto: number,
  members: SplitMember[]
): Omit<TransactionSplit, 'id' | 'transaction_id' | 'pagado' | 'fecha_pago'>[] {
  if (members.length === 0) throw new Error('Se requiere al menos un miembro');
  if (monto <= 0) throw new Error('El monto debe ser mayor a cero');

  const totalPorcentaje = members.reduce((sum, m) => sum + (m.porcentaje ?? 0), 0);
  if (Math.abs(totalPorcentaje - 100) > 0.01) {
    throw new Error('Los porcentajes deben sumar 100%');
  }

  return members.map((member) => ({
    user_id: member.user_id,
    porcentaje: member.porcentaje ?? 0,
    monto: Math.round(monto * ((member.porcentaje ?? 0) / 100) * 100) / 100,
  }));
}

export function calculateNetDebts(
  splits: Array<{ user_id: string; monto: number; pagado: boolean; pagador_user_id: string }>
): Array<{ deudor_user_id: string; acreedor_user_id: string; monto: number }> {
  const balances = new Map<string, number>();

  for (const split of splits) {
    if (!split.pagado) {
      const current = balances.get(split.user_id) ?? 0;
      balances.set(split.user_id, current - split.monto);

      const acreedorCurrent = balances.get(split.pagador_user_id) ?? 0;
      balances.set(split.pagador_user_id, acreedorCurrent + split.monto);
    }
  }

  const debts: Array<{ deudor_user_id: string; acreedor_user_id: string; monto: number }> = [];

  for (const [userId, balance] of balances.entries()) {
    if (balance < 0) {
      for (const [acreedorId, acreedorBalance] of balances.entries()) {
        if (acreedorBalance > 0 && userId !== acreedorId) {
          const debtAmount = Math.min(Math.abs(balance), acreedorBalance);
          if (debtAmount > 0.01) {
            debts.push({
              deudor_user_id: userId,
              acreedor_user_id: acreedorId,
              monto: Math.round(debtAmount * 100) / 100,
            });
          }
        }
      }
    }
  }

  return debts;
}
