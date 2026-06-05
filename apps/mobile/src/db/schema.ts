import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const dbSchema = appSchema({
  version: 1,
  tables: [
    tableSchema({
      name: 'transactions',
      columns: [
        { name: 'user_id', type: 'string' },
        { name: 'household_id', type: 'string', isOptional: true },
        { name: 'tipo', type: 'string' },
        { name: 'monto', type: 'number' },
        { name: 'moneda', type: 'string' },
        { name: 'categoria_id', type: 'string', isOptional: true },
        { name: 'payment_method_id', type: 'string', isOptional: true },
        { name: 'descripcion', type: 'string', isOptional: true },
        { name: 'nota', type: 'string', isOptional: true },
        { name: 'fecha', type: 'string' },
        { name: 'es_recurrente', type: 'boolean' },
        { name: 'es_compartida', type: 'boolean' },
        { name: 'deleted_at', type: 'string', isOptional: true },
        { name: 'server_updated_at', type: 'string' },
        // Denormalized category fields for offline display
        { name: 'categoria_nombre', type: 'string', isOptional: true },
        { name: 'categoria_icono', type: 'string', isOptional: true },
        { name: 'categoria_color', type: 'string', isOptional: true },
      ],
    }),
    tableSchema({
      name: 'categories',
      columns: [
        { name: 'nombre', type: 'string' },
        { name: 'icono', type: 'string' },
        { name: 'color', type: 'string' },
        { name: 'tipo', type: 'string' },
        { name: 'scope', type: 'string' },
        { name: 'household_id', type: 'string', isOptional: true },
        { name: 'user_id', type: 'string', isOptional: true },
        { name: 'es_sistema', type: 'boolean' },
        { name: 'archivada', type: 'boolean' },
      ],
    }),
    tableSchema({
      name: 'payment_methods',
      columns: [
        { name: 'nombre', type: 'string' },
        { name: 'tipo', type: 'string' },
        { name: 'user_id', type: 'string' },
      ],
    }),
  ],
});
