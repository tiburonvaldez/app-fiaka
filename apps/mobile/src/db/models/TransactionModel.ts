import { Model } from '@nozbe/watermelondb';

export class TransactionModel extends Model {
  static override table = 'transactions';

  get userId() { return this._getRaw('user_id') as string; }
  get householdId() { return this._getRaw('household_id') as string | null; }
  get tipo() { return this._getRaw('tipo') as 'ingreso' | 'egreso'; }
  get monto() { return this._getRaw('monto') as number; }
  get moneda() { return this._getRaw('moneda') as string; }
  get categoriaId() { return this._getRaw('categoria_id') as string | null; }
  get paymentMethodId() { return this._getRaw('payment_method_id') as string | null; }
  get descripcion() { return this._getRaw('descripcion') as string | null; }
  get nota() { return this._getRaw('nota') as string | null; }
  get fecha() { return this._getRaw('fecha') as string; }
  get esRecurrente() { return this._getRaw('es_recurrente') as boolean; }
  get esCompartida() { return this._getRaw('es_compartida') as boolean; }
  get deletedAt() { return this._getRaw('deleted_at') as string | null; }
  get serverUpdatedAt() { return this._getRaw('server_updated_at') as string; }
  get categoriaNombre() { return this._getRaw('categoria_nombre') as string | null; }
  get categoriaIcono() { return this._getRaw('categoria_icono') as string | null; }
  get categoriaColor() { return this._getRaw('categoria_color') as string | null; }
}
