export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_logs: {
        Row: {
          accion: string
          admin_user_id: string
          created_at: string
          entidad: string
          entidad_id: string
          id: string
          metadata: Json
        }
        Insert: {
          accion: string
          admin_user_id: string
          created_at?: string
          entidad: string
          entidad_id: string
          id?: string
          metadata?: Json
        }
        Update: {
          accion?: string
          admin_user_id?: string
          created_at?: string
          entidad?: string
          entidad_id?: string
          id?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "admin_logs_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          id: string
          nombre_archivo: string
          ocr_resultado: Json | null
          tamano_bytes: number
          tipo: string
          transaction_id: string
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          nombre_archivo: string
          ocr_resultado?: Json | null
          tamano_bytes: number
          tipo: string
          transaction_id: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          nombre_archivo?: string
          ocr_resultado?: Json | null
          tamano_bytes?: number
          tipo?: string
          transaction_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "attachments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      balance_adjustments: {
        Row: {
          created_at: string
          fecha: string
          id: string
          motivo: string | null
          monto: number
          payment_method_id: string
          saldo_anterior: number
          saldo_nuevo: number
          user_id: string
        }
        Insert: {
          created_at?: string
          fecha?: string
          id?: string
          motivo?: string | null
          monto: number
          payment_method_id: string
          saldo_anterior: number
          saldo_nuevo: number
          user_id: string
        }
        Update: {
          created_at?: string
          fecha?: string
          id?: string
          motivo?: string | null
          monto?: number
          payment_method_id?: string
          saldo_anterior?: number
          saldo_nuevo?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "balance_adjustments_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "balance_adjustments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      budgets: {
        Row: {
          activo: boolean
          category_id: string
          created_at: string
          household_id: string | null
          id: string
          monto_limite: number
          periodo: string
          user_id: string | null
        }
        Insert: {
          activo?: boolean
          category_id: string
          created_at?: string
          household_id?: string | null
          id?: string
          monto_limite: number
          periodo?: string
          user_id?: string | null
        }
        Update: {
          activo?: boolean
          category_id?: string
          created_at?: string
          household_id?: string | null
          id?: string
          monto_limite?: number
          periodo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          archivada: boolean
          color: string
          created_at: string
          es_sistema: boolean
          es_ahorro: boolean
          fecha_objetivo: string | null
          household_id: string | null
          icono: string
          id: string
          monto_objetivo: number | null
          nombre: string
          parent_id: string | null
          scope: string
          tipo: string
          user_id: string | null
        }
        Insert: {
          archivada?: boolean
          color: string
          created_at?: string
          es_sistema?: boolean
          es_ahorro?: boolean
          fecha_objetivo?: string | null
          household_id?: string | null
          icono: string
          id?: string
          monto_objetivo?: number | null
          nombre: string
          parent_id?: string | null
          scope: string
          tipo: string
          user_id?: string | null
        }
        Update: {
          archivada?: boolean
          color?: string
          created_at?: string
          es_sistema?: boolean
          es_ahorro?: boolean
          fecha_objetivo?: string | null
          household_id?: string | null
          icono?: string
          id?: string
          monto_objetivo?: number | null
          nombre?: string
          parent_id?: string | null
          scope?: string
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      debts: {
        Row: {
          acreedor_user_id: string
          created_at: string
          deudor_user_id: string
          fecha_pago: string | null
          historial_pagos: Json
          household_id: string
          id: string
          moneda: string
          monto: number
          pagada: boolean
          transaction_id: string | null
        }
        Insert: {
          acreedor_user_id: string
          created_at?: string
          deudor_user_id: string
          fecha_pago?: string | null
          historial_pagos?: Json
          household_id: string
          id?: string
          moneda?: string
          monto: number
          pagada?: boolean
          transaction_id?: string | null
        }
        Update: {
          acreedor_user_id?: string
          created_at?: string
          deudor_user_id?: string
          fecha_pago?: string | null
          historial_pagos?: Json
          household_id?: string
          id?: string
          moneda?: string
          monto?: number
          pagada?: boolean
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "debts_acreedor_user_id_fkey"
            columns: ["acreedor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_deudor_user_id_fkey"
            columns: ["deudor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      email_suggestions: {
        Row: {
          categoria_id: string | null
          comercio: string | null
          created_at: string
          estado: string
          fecha: string | null
          gmail_message_id: string
          id: string
          moneda: string
          monto: number | null
          source: string
          tipo: string
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          categoria_id?: string | null
          comercio?: string | null
          created_at?: string
          estado?: string
          fecha?: string | null
          gmail_message_id: string
          id?: string
          moneda?: string
          monto?: number | null
          source: string
          tipo?: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          categoria_id?: string | null
          comercio?: string | null
          created_at?: string
          estado?: string
          fecha?: string | null
          gmail_message_id?: string
          id?: string
          moneda?: string
          monto?: number | null
          source?: string
          tipo?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_suggestions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_suggestions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_suggestions_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_suggestions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_connections: {
        Row: {
          active: boolean
          connected_at: string
          google_email: string
          id: string
          last_synced_at: string | null
          refresh_token: string
          user_id: string
        }
        Insert: {
          active?: boolean
          connected_at?: string
          google_email: string
          id?: string
          last_synced_at?: string | null
          refresh_token: string
          user_id: string
        }
        Update: {
          active?: boolean
          connected_at?: string
          google_email?: string
          id?: string
          last_synced_at?: string | null
          refresh_token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gmail_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          estado: string
          household_id: string
          id: string
          joined_at: string
          rol: string
          user_id: string
        }
        Insert: {
          estado?: string
          household_id: string
          id?: string
          joined_at?: string
          rol?: string
          user_id: string
        }
        Update: {
          estado?: string
          household_id?: string
          id?: string
          joined_at?: string
          rol?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      household_settlements: {
        Row: {
          created_at: string
          created_by: string
          deleted_at: string | null
          fecha: string
          from_adjustment_id: string | null
          from_payment_method_id: string | null
          from_user_id: string
          household_id: string
          id: string
          monto: number
          periodo: string
          to_adjustment_id: string | null
          to_payment_method_id: string | null
          to_user_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          deleted_at?: string | null
          fecha?: string
          from_adjustment_id?: string | null
          from_payment_method_id?: string | null
          from_user_id: string
          household_id: string
          id?: string
          monto: number
          periodo: string
          to_adjustment_id?: string | null
          to_payment_method_id?: string | null
          to_user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          fecha?: string
          from_adjustment_id?: string | null
          from_payment_method_id?: string | null
          from_user_id?: string
          household_id?: string
          id?: string
          monto?: number
          periodo?: string
          to_adjustment_id?: string | null
          to_payment_method_id?: string | null
          to_user_id?: string
        }
        Relationships: []
      }
      households: {
        Row: {
          admin_user_id: string
          codigo_invitacion: string
          created_at: string
          descripcion: string | null
          foto_path: string | null
          id: string
          link_invitacion: string
          nombre: string
          tipo: string
        }
        Insert: {
          admin_user_id: string
          codigo_invitacion: string
          created_at?: string
          descripcion?: string | null
          foto_path?: string | null
          id?: string
          link_invitacion?: string
          nombre: string
          tipo?: string
        }
        Update: {
          admin_user_id?: string
          codigo_invitacion?: string
          created_at?: string
          descripcion?: string | null
          foto_path?: string | null
          id?: string
          link_invitacion?: string
          nombre?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      installment_plans: {
        Row: {
          cantidad_cuotas: number
          categoria_id: string
          created_at: string
          descripcion: string | null
          fecha_compra: string
          id: string
          moneda: string
          monto_final: number | null
          monto_total: number
          payment_method_id: string
          primera_cuota_fecha: string
          sin_interes: boolean
          user_id: string
        }
        Insert: {
          cantidad_cuotas: number
          categoria_id: string
          created_at?: string
          descripcion?: string | null
          fecha_compra: string
          id?: string
          moneda?: string
          monto_final?: number | null
          monto_total: number
          payment_method_id: string
          primera_cuota_fecha: string
          sin_interes?: boolean
          user_id: string
        }
        Update: {
          cantidad_cuotas?: number
          categoria_id?: string
          created_at?: string
          descripcion?: string | null
          fecha_compra?: string
          id?: string
          moneda?: string
          monto_final?: number | null
          monto_total?: number
          payment_method_id?: string
          primera_cuota_fecha?: string
          sin_interes?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "installment_plans_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          alerta_porcentaje: number | null
          archivado: boolean
          banco: string | null
          color: string | null
          created_at: string
          dia_cierre: number | null
          dia_vencimiento: number | null
          id: string
          limite: number | null
          marca: string | null
          nombre: string
          saldo_inicial: number
          tipo: string
          user_id: string
        }
        Insert: {
          alerta_porcentaje?: number | null
          archivado?: boolean
          banco?: string | null
          color?: string | null
          created_at?: string
          dia_cierre?: number | null
          dia_vencimiento?: number | null
          id?: string
          limite?: number | null
          marca?: string | null
          nombre: string
          saldo_inicial?: number
          tipo: string
          user_id: string
        }
        Update: {
          alerta_porcentaje?: number | null
          archivado?: boolean
          banco?: string | null
          color?: string | null
          created_at?: string
          dia_cierre?: number | null
          dia_vencimiento?: number | null
          id?: string
          limite?: number | null
          marca?: string | null
          nombre?: string
          saldo_inicial?: number
          tipo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          plataforma: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          plataforma: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          plataforma?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_occurrences: {
        Row: {
          confirmed_at: string | null
          created_at: string
          estado: string
          id: string
          monto_confirmado: number | null
          periodo: string
          template_id: string
          transaction_id: string | null
        }
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          estado?: string
          id?: string
          monto_confirmado?: number | null
          periodo: string
          template_id: string
          transaction_id?: string | null
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          estado?: string
          id?: string
          monto_confirmado?: number | null
          periodo?: string
          template_id?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_occurrences_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "recurring_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_occurrences_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_templates: {
        Row: {
          activa: boolean
          categoria_id: string
          created_at: string
          descripcion: string | null
          dia_del_mes: number
          frecuencia: string
          household_id: string | null
          id: string
          mes_del_anio: number | null
          moneda: string
          monto: number
          monto_variable: boolean
          payment_method_id: string | null
          tipo: string
          user_id: string | null
        }
        Insert: {
          activa?: boolean
          categoria_id: string
          created_at?: string
          descripcion?: string | null
          dia_del_mes: number
          frecuencia?: string
          household_id?: string | null
          id?: string
          mes_del_anio?: number | null
          moneda?: string
          monto: number
          monto_variable?: boolean
          payment_method_id?: string | null
          tipo: string
          user_id?: string | null
        }
        Update: {
          activa?: boolean
          categoria_id?: string
          created_at?: string
          descripcion?: string | null
          dia_del_mes?: number
          frecuencia?: string
          household_id?: string | null
          id?: string
          mes_del_anio?: number | null
          moneda?: string
          monto?: number
          monto_variable?: boolean
          payment_method_id?: string | null
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recurring_templates_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_templates_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_templates_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_templates_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_templates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      savings_adjustments: {
        Row: {
          created_at: string
          fecha: string
          goal_id: string | null
          id: string
          motivo: string | null
          monto: number
          saldo_anterior: number
          saldo_nuevo: number
          user_id: string
        }
        Insert: {
          created_at?: string
          fecha?: string
          goal_id?: string | null
          id?: string
          motivo?: string | null
          monto: number
          saldo_anterior: number
          saldo_nuevo: number
          user_id: string
        }
        Update: {
          created_at?: string
          fecha?: string
          goal_id?: string | null
          id?: string
          motivo?: string | null
          monto?: number
          saldo_anterior?: number
          saldo_nuevo?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_adjustments_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "savings_adjustments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_splits: {
        Row: {
          fecha_pago: string | null
          id: string
          monto: number
          pagado: boolean
          porcentaje: number
          transaction_id: string
          user_id: string
        }
        Insert: {
          fecha_pago?: string | null
          id?: string
          monto: number
          pagado?: boolean
          porcentaje: number
          transaction_id: string
          user_id: string
        }
        Update: {
          fecha_pago?: string | null
          id?: string
          monto?: number
          pagado?: boolean
          porcentaje?: number
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_splits_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_splits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          categoria_id: string
          created_at: string
          cuota_numero: number | null
          deleted_at: string | null
          descripcion: string | null
          es_compartida: boolean
          es_recurrente: boolean
          estado_sync: string
          fecha: string
          household_id: string | null
          id: string
          installment_plan_id: string | null
          moneda: string
          monto: number
          nota: string | null
          payment_method_id: string
          recurrencia_config: Json | null
          tipo: string
          tipo_producto: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          categoria_id: string
          created_at?: string
          cuota_numero?: number | null
          deleted_at?: string | null
          descripcion?: string | null
          es_compartida?: boolean
          es_recurrente?: boolean
          estado_sync?: string
          fecha: string
          household_id?: string | null
          id?: string
          installment_plan_id?: string | null
          moneda?: string
          monto: number
          nota?: string | null
          payment_method_id: string
          recurrencia_config?: Json | null
          tipo: string
          tipo_producto?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          categoria_id?: string
          created_at?: string
          cuota_numero?: number | null
          deleted_at?: string | null
          descripcion?: string | null
          es_compartida?: boolean
          es_recurrente?: boolean
          estado_sync?: string
          fecha?: string
          household_id?: string | null
          id?: string
          installment_plan_id?: string | null
          moneda?: string
          monto?: number
          nota?: string | null
          payment_method_id?: string
          recurrencia_config?: Json | null
          tipo?: string
          tipo_producto?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_installment_plan_id_fkey"
            columns: ["installment_plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      transfers: {
        Row: {
          created_at: string
          deleted_at: string | null
          descripcion: string | null
          fecha: string
          from_payment_method_id: string
          id: string
          moneda: string
          monto: number
          to_payment_method_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          descripcion?: string | null
          fecha?: string
          from_payment_method_id: string
          id?: string
          moneda?: string
          monto: number
          to_payment_method_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          descripcion?: string | null
          fecha?: string
          from_payment_method_id?: string
          id?: string
          moneda?: string
          monto?: number
          to_payment_method_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfers_from_payment_method_id_fkey"
            columns: ["from_payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_to_payment_method_id_fkey"
            columns: ["to_payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_category_preferences: {
        Row: {
          category_id: string
          color_personalizado: string | null
          hidden: boolean
          icono_personalizado: string | null
          id: string
          nombre_personalizado: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          category_id: string
          color_personalizado?: string | null
          hidden?: boolean
          icono_personalizado?: string | null
          id?: string
          nombre_personalizado?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string
          color_personalizado?: string | null
          hidden?: boolean
          icono_personalizado?: string | null
          id?: string
          nombre_personalizado?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_category_preferences_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_category_preferences_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories_for_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_category_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          apellido: string | null
          apodo: string | null
          avatar_url: string | null
          biometrico_activo: boolean
          created_at: string
          deleted_at: string | null
          email: string
          id: string
          moneda_preferida: string
          nombre: string
          notificaciones_config: Json
          onboarding_completado: boolean
          telefono: string | null
        }
        Insert: {
          apellido?: string | null
          apodo?: string | null
          avatar_url?: string | null
          biometrico_activo?: boolean
          created_at?: string
          deleted_at?: string | null
          email: string
          id: string
          moneda_preferida?: string
          nombre: string
          notificaciones_config?: Json
          onboarding_completado?: boolean
          telefono?: string | null
        }
        Update: {
          apellido?: string | null
          apodo?: string | null
          avatar_url?: string | null
          biometrico_activo?: boolean
          created_at?: string
          deleted_at?: string | null
          email?: string
          id?: string
          moneda_preferida?: string
          nombre?: string
          notificaciones_config?: Json
          onboarding_completado?: boolean
          telefono?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      categories_for_user: {
        Row: {
          archivada: boolean | null
          color: string | null
          created_at: string | null
          es_sistema: boolean | null
          household_id: string | null
          icono: string | null
          id: string | null
          nombre: string | null
          scope: string | null
          tiene_personalizacion: boolean | null
          tipo: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      adjust_account_balance: {
        Args: { p_payment_method_id: string; p_saldo_real: number }
        Returns: number
      }
      adjust_savings: {
        Args: { p_goal_id: string; p_saldo_real: number; p_motivo?: string }
        Returns: number
      }
      approve_member: {
        Args: { p_household_id: string; p_user_id: string }
        Returns: undefined
      }
      confirm_email_suggestion: {
        Args: {
          p_categoria_id: string
          p_descripcion?: string
          p_fecha?: string
          p_monto: number
          p_suggestion_id: string
        }
        Returns: string
      }
      confirm_recurring_occurrence: {
        Args: { p_fecha?: string; p_monto: number; p_occurrence_id: string }
        Returns: string
      }
      dismiss_email_suggestion: {
        Args: { p_suggestion_id: string }
        Returns: undefined
      }
      generate_invite_code: { Args: never; Returns: string }
      get_my_plan: { Args: never; Returns: Json }
      start_trial: { Args: { p_plan: string }; Returns: Json }
      get_account_balances: {
        Args: { p_today?: string }
        Returns: {
          a_pagar_proximo: number
          banco: string
          color: string
          deuda_total: number
          limite: number
          mes_egresos: number
          mes_ingresos: number
          mes_transfer_in: number
          mes_transfer_out: number
          nombre: string
          payment_method_id: string
          proximo_vencimiento: string
          saldo: number
          saldo_inicial: number
          tipo: string
        }[]
      }
      get_account_ledger: {
        Args: { p_from: string; p_payment_method_id: string; p_to: string }
        Returns: Json
      }
      get_budget_spent: { Args: { p_budget_id: string }; Returns: number }
      get_gmail_connection_status: {
        Args: never
        Returns: {
          active: boolean
          connected_at: string
          google_email: string
          last_synced_at: string
        }[]
      }
      get_goal_saved: { Args: { p_category_id: string }; Returns: number }
      get_upcoming_recurrents: {
        Args: { p_days_ahead?: number }
        Returns: {
          categoria_id: string
          created_at: string
          cuota_numero: number | null
          deleted_at: string | null
          descripcion: string | null
          es_compartida: boolean
          es_recurrente: boolean
          estado_sync: string
          fecha: string
          household_id: string | null
          id: string
          installment_plan_id: string | null
          moneda: string
          monto: number
          nota: string | null
          payment_method_id: string
          recurrencia_config: Json | null
          tipo: string
          tipo_producto: string | null
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "transactions"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      regenerate_household_invite: {
        Args: { p_household_id: string }
        Returns: {
          admin_user_id: string
          codigo_invitacion: string
          created_at: string
          descripcion: string | null
          foto_path: string | null
          id: string
          link_invitacion: string
          nombre: string
          tipo: string
        }
        SetofOptions: {
          from: "*"
          to: "households"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reject_member: {
        Args: { p_household_id: string; p_user_id: string }
        Returns: undefined
      }
      settle_household: {
        Args: {
          p_household_id: string
          p_i_paid: boolean
          p_monto: number
          p_other_user_id: string
          p_payment_method_id: string
          p_periodo: string
        }
        Returns: string
      }
      complete_settlement: {
        Args: { p_payment_method_id: string; p_settlement_id: string }
        Returns: undefined
      }
      undo_settlement: {
        Args: { p_settlement_id: string }
        Returns: undefined
      }
      withdraw_savings: {
        Args: { p_ahorro_id: string; p_monto: number; p_payment_method_id: string }
        Returns: undefined
      }
      undo_recurring_occurrence: {
        Args: { p_occurrence_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
