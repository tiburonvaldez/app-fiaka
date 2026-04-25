import type { Transaction } from '@fiaka/shared';

const ANTHROPIC_API_KEY = process.env['EXPO_PUBLIC_ANTHROPIC_API_KEY'];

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

export const AiService = {
  async extractFromReceipt(base64Image: string): Promise<OcrResult> {
    if (!ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY no configurado');

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: 'image/jpeg',
                  data: base64Image,
                },
              },
              {
                type: 'text',
                text: `Analizá este comprobante/ticket y extraé la siguiente información en JSON:
{
  "monto_detectado": número (monto total, null si no encontrás),
  "texto": "texto completo del ticket",
  "confianza": número entre 0 y 1 indicando tu confianza en el monto detectado,
  "fecha_detectada": "YYYY-MM-DD" (null si no encontrás),
  "establecimiento": "nombre del comercio" (null si no encontrás)
}
Respondé SOLO con el JSON, sin texto adicional.`,
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) throw new Error('Error al procesar imagen con IA');

    const result = (await response.json()) as { content: Array<{ text: string }> };
    const text = result.content[0]?.text ?? '{}';

    return JSON.parse(text) as OcrResult;
  },

  async searchTransactions(
    query: string,
    transactions: Transaction[]
  ): Promise<SearchResult> {
    if (!ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY no configurado');

    const transactionsSummary = transactions.slice(0, 200).map((t) => ({
      id: t.id,
      tipo: t.tipo,
      monto: t.monto,
      moneda: t.moneda,
      fecha: t.fecha,
      descripcion: t.descripcion,
      categoria_id: t.categoria_id,
    }));

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 2048,
        messages: [
          {
            role: 'user',
            content: `Sos un asistente de finanzas personales. El usuario tiene estas transacciones:
${JSON.stringify(transactionsSummary, null, 2)}

Pregunta del usuario: "${query}"

Respondé en JSON con este formato:
{
  "respuesta": "respuesta en español en lenguaje natural respondiendo la pregunta",
  "transacciones_filtradas": ["id1", "id2"] (IDs de las transacciones relevantes, array vacío si no aplica)
}
Respondé SOLO con el JSON.`,
          },
        ],
      }),
    });

    if (!response.ok) throw new Error('Error en búsqueda IA');

    const result = (await response.json()) as { content: Array<{ text: string }> };
    const text = result.content[0]?.text ?? '{}';

    return JSON.parse(text) as SearchResult;
  },
};
