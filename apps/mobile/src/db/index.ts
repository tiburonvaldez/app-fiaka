import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import { dbSchema } from './schema';
import { CategoryModel } from './models/CategoryModel';
import { PaymentMethodModel } from './models/PaymentMethodModel';
import { TransactionModel } from './models/TransactionModel';

let database: Database;

try {
  const adapter = new SQLiteAdapter({
    schema: dbSchema,
    dbName: 'fiaka',
    jsi: false,
    onSetUpError: (error) => {
      console.error('[WatermelonDB] setup error:', error);
    },
  });

  database = new Database({
    adapter,
    modelClasses: [TransactionModel, CategoryModel, PaymentMethodModel],
  });

  console.log('[WatermelonDB] initialized OK');
} catch (e) {
  console.error('[WatermelonDB] init crashed:', e);
  // @ts-ignore
  database = null;
}

export { database };
