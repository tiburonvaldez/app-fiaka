// Este archivo se genera automáticamente con: supabase gen types typescript --local
// No editar manualmente. Ejecutar `npm run generate-types` desde packages/database.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          nombre: string;
          avatar_url: string | null;
          telefono: string | null;
          moneda_preferida: string;
          notificaciones_config: Json;
          biometrico_activo: boolean;
          created_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id: string;
          email: string;
          nombre: string;
          avatar_url?: string | null;
          telefono?: string | null;
          moneda_preferida?: string;
          notificaciones_config?: Json;
          biometrico_activo?: boolean;
          created_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          email?: string;
          nombre?: string;
          avatar_url?: string | null;
          telefono?: string | null;
          moneda_preferida?: string;
          notificaciones_config?: Json;
          biometrico_activo?: boolean;
          deleted_at?: string | null;
        };
      };
      households: {
        Row: {
          id: string;
          nombre: string;
          admin_user_id: string;
          codigo_invitacion: string;
          link_invitacion: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          nombre: string;
          admin_user_id: string;
          codigo_invitacion: string;
          link_invitacion: string;
          created_at?: string;
        };
        Update: {
          nombre?: string;
          admin_user_id?: string;
          codigo_invitacion?: string;
          link_invitacion?: string;
        };
      };
      household_members: {
        Row: {
          id: string;
          household_id: string;
          user_id: string;
          rol: string;
          joined_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          user_id: string;
          rol?: string;
          joined_at?: string;
        };
        Update: {
          rol?: string;
        };
      };
      categories: {
        Row: {
          id: string;
          nombre: string;
          color: string;
          icono: string;
          tipo: string;
          scope: string;
          household_id: string | null;
          user_id: string | null;
          es_sistema: boolean;
          archivada: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nombre: string;
          color: string;
          icono: string;
          tipo: string;
          scope: string;
          household_id?: string | null;
          user_id?: string | null;
          es_sistema?: boolean;
          archivada?: boolean;
          created_at?: string;
        };
        Update: {
          nombre?: string;
          color?: string;
          icono?: string;
          tipo?: string;
          scope?: string;
          archivada?: boolean;
        };
      };
      payment_methods: {
        Row: {
          id: string;
          nombre: string;
          tipo: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          nombre: string;
          tipo: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          nombre?: string;
          tipo?: string;
        };
      };
      budgets: {
        Row: {
          id: string;
          household_id: string | null;
          user_id: string | null;
          category_id: string;
          monto_limite: number;
          periodo: string;
          activo: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id?: string | null;
          user_id?: string | null;
          category_id: string;
          monto_limite: number;
          periodo?: string;
          activo?: boolean;
          created_at?: string;
        };
        Update: {
          monto_limite?: number;
          activo?: boolean;
        };
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          household_id: string | null;
          tipo: string;
          monto: number;
          moneda: string;
          categoria_id: string;
          payment_method_id: string | null;
          descripcion: string | null;
          nota: string | null;
          tipo_producto: string | null;
          fecha: string;
          es_recurrente: boolean;
          recurrencia_config: Json | null;
          es_compartida: boolean;
          estado_sync: string;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          household_id?: string | null;
          tipo: string;
          monto: number;
          moneda?: string;
          categoria_id: string;
          payment_method_id?: string | null;
          descripcion?: string | null;
          nota?: string | null;
          tipo_producto?: string | null;
          fecha: string;
          es_recurrente?: boolean;
          recurrencia_config?: Json | null;
          es_compartida?: boolean;
          estado_sync?: string;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          tipo?: string;
          monto?: number;
          moneda?: string;
          categoria_id?: string;
          payment_method_id?: string | null;
          descripcion?: string | null;
          nota?: string | null;
          tipo_producto?: string | null;
          fecha?: string;
          es_recurrente?: boolean;
          recurrencia_config?: Json | null;
          es_compartida?: boolean;
          estado_sync?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
      };
      transaction_splits: {
        Row: {
          id: string;
          transaction_id: string;
          user_id: string;
          monto: number;
          porcentaje: number;
          pagado: boolean;
          fecha_pago: string | null;
        };
        Insert: {
          id?: string;
          transaction_id: string;
          user_id: string;
          monto: number;
          porcentaje: number;
          pagado?: boolean;
          fecha_pago?: string | null;
        };
        Update: {
          pagado?: boolean;
          fecha_pago?: string | null;
        };
      };
      attachments: {
        Row: {
          id: string;
          transaction_id: string;
          url: string;
          tipo: string;
          nombre_archivo: string;
          tamano_bytes: number;
          ocr_resultado: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          transaction_id: string;
          url: string;
          tipo: string;
          nombre_archivo: string;
          tamano_bytes: number;
          ocr_resultado?: Json | null;
          created_at?: string;
        };
        Update: {
          ocr_resultado?: Json | null;
        };
      };
      debts: {
        Row: {
          id: string;
          household_id: string;
          deudor_user_id: string;
          acreedor_user_id: string;
          monto: number;
          moneda: string;
          transaction_id: string | null;
          pagada: boolean;
          fecha_pago: string | null;
          historial_pagos: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          household_id: string;
          deudor_user_id: string;
          acreedor_user_id: string;
          monto: number;
          moneda?: string;
          transaction_id?: string | null;
          pagada?: boolean;
          fecha_pago?: string | null;
          historial_pagos?: Json;
          created_at?: string;
        };
        Update: {
          monto?: number;
          pagada?: boolean;
          fecha_pago?: string | null;
          historial_pagos?: Json;
        };
      };
      push_tokens: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          plataforma: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          plataforma: string;
          created_at?: string;
        };
        Update: {
          token?: string;
        };
      };
      admin_logs: {
        Row: {
          id: string;
          admin_user_id: string;
          accion: string;
          entidad: string;
          entidad_id: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_user_id: string;
          accion: string;
          entidad: string;
          entidad_id: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: Record<string, never>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
};
