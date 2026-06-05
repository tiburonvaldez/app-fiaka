import { supabase } from './supabase';

type OcrResult = {
  monto_detectado: number | null;
  texto: string;
  confianza: number;
  fecha_detectada: string | null;
  establecimiento: string | null;
};

type SearchResult = {
  respuesta: string;
  transacciones_filtradas: string[];
};

type TransactionSummaryItem = {
  id: string;
  tipo: string;
  monto: number;
  moneda: string;
  fecha: string;
  descripcion: string | null;
  categoria?: string | null;
};

async function callAiProxy<T>(body: Record<string, unknown>): Promise<T> {
  // invoke() inyecta el header Authorization automáticamente desde la sesión activa
  const { data, error } = await supabase.functions.invoke<T>('ai-proxy', { body });

  if (error) {
    // Fix #8: detectar 401 (sesión expirada) y forzar re-login en lugar de mostrar error genérico.
    // FunctionsHttpError expone el Response original en `.context`.
    const httpStatus = (error as { context?: { status?: number } }).context?.status;
    if (httpStatus === 401) {
      // Limpiar la sesión local para que useAuth redirija al login automáticamente
      supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      throw new Error('Tu sesión expiró. Iniciá sesión nuevamente.');
    }
    throw new Error(error.message ?? 'Error en el servicio de IA');
  }

  if (!data) throw new Error('Respuesta vacía del servicio de IA');
  return data;
}

export const AiService = {
  async extractFromReceipt(base64Image: string): Promise<OcrResult> {
    return callAiProxy<OcrResult>({ action: 'ocr', base64Image });
  },

  async searchTransactions(
    query: string,
    transactions: TransactionSummaryItem[]
  ): Promise<SearchResult> {
    return callAiProxy<SearchResult>({
      action: 'search',
      query,
      transactions: transactions.slice(0, 200),
    });
  },
};
