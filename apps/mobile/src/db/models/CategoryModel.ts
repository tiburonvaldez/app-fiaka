import { Model } from '@nozbe/watermelondb';

export class CategoryModel extends Model {
  static override table = 'categories';

  get nombre() { return this._getRaw('nombre') as string; }
  get icono() { return this._getRaw('icono') as string; }
  get color() { return this._getRaw('color') as string; }
  get tipo() { return this._getRaw('tipo') as string; }
  get scope() { return this._getRaw('scope') as string; }
  get householdId() { return this._getRaw('household_id') as string | null; }
  get userId() { return this._getRaw('user_id') as string | null; }
  get esSistema() { return this._getRaw('es_sistema') as boolean; }
  get archivada() { return this._getRaw('archivada') as boolean; }
}
