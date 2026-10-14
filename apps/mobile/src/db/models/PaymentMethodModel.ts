import { Model } from '@nozbe/watermelondb';

export class PaymentMethodModel extends Model {
  static override table = 'payment_methods';

  get nombre() { return this._getRaw('nombre') as string; }
  get tipo() { return this._getRaw('tipo') as string; }
  get userId() { return this._getRaw('user_id') as string; }
}
