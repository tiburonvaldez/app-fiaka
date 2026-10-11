#!/usr/bin/env node
/**
 * post-review.mjs
 * Detecta severidad en la salida de /review y /cso, construye el comentario
 * del PR y lo publica (o actualiza si ya existe).
 *
 * Salida (para GITHUB_OUTPUT):
 *   blocked=true|false   (hallazgos Críticos/Altos en /review o /cso)
 *   errored=true|false   (alguna revisión no pudo correr)
 */

import { readFileSync, writeFileSync } from 'fs';
import { execSync }                    from 'child_process';
import { parseArgs }                   from 'util';

// ─── Args ─────────────────────────────────────────────────────────────────────

const { values: args } = parseArgs({
  args: process.argv.slice(2),
  options: {
    pr:       { type: 'string' },
    repo:     { type: 'string' },
    'run-url': { type: 'string' },
    review:   { type: 'string' },
    cso:      { type: 'string' },
  },
});

const reviewText = readFileSync(args.review, 'utf8');
const csoText    = readFileSync(args.cso,    'utf8');

// ─── Detección de severidad ────────────────────────────────────────────────────
// Captura etiquetas de severidad Crítica/Alta en los formatos que producen
// /code-review y /review de gstack (español e inglés, tablas y texto libre).
const CRITICAL_HIGH_RE = new RegExp(
  [
    '\\*\\*(Crítico|Critical|Alto|High)\\*\\*',  // **Crítico**, **High**
    '\\|\\s*(Crítico|Critical|Alto|High)\\s*\\|', // | Alto |  (tablas)
    '\\[CRITICAL\\]',                              // [CRITICAL]
    '\\[HIGH\\]',                                  // [HIGH]
    'severity:\\s*(critical|high)',                // severity: critical
  ].join('|'),
  'i'
);

// Bloquea por hallazgos graves de CUALQUIERA de las dos revisiones (antes solo
// miraba /review: un Crítico de seguridad de /cso no frenaba el merge).
const blocked = CRITICAL_HIGH_RE.test(reviewText) || CRITICAL_HIGH_RE.test(csoText);

// Si una revisión no pudo correr (ej. una opción inválida del CLI), NO es un
// "sin hallazgos": el check tiene que fallar. Antes daba un falso ✅.
const ERROR_MARK = 'terminó con error';
const errored = reviewText.includes(ERROR_MARK) || csoText.includes(ERROR_MARK);

// ─── Construir comentario ─────────────────────────────────────────────────────

const MARKER = '<!-- fiaka-ai-review -->';

const header = errored
  ? '## ⚠️ La revisión no pudo correr\n\n' +
    '> Una de las revisiones terminó con error (ver abajo). El check falla hasta que corra bien: un error no cuenta como aprobado.\n'
  : blocked
  ? '## ⛔ Merge bloqueado — se encontraron hallazgos Críticos o Altos\n\n' +
    '> El check fallará hasta que los problemas marcados como **Crítico** o **Alto** sean resueltos o descartados.\n'
  : '## ✅ Review completado — sin hallazgos bloqueantes\n';

const comment = [
  MARKER,
  header,
  '',
  '---',
  '',
  '## 🔍 Code Review (`/review`)',
  '',
  reviewText.trim(),
  '',
  '---',
  '',
  '## 🔒 Security Audit (`/cso`)',
  '',
  csoText.trim(),
  '',
  '---',
  `*Generado por [Fiaka AI Review](${args['run-url']}) · ` +
    `[Configuración](.github/workflows/ai-review.yml)*`,
].join('\n');

// Escribir a archivo temporal para evitar problemas de escaping en shell
const COMMENT_FILE = '/tmp/ai-review-comment.md';
writeFileSync(COMMENT_FILE, comment, 'utf8');

// ─── Publicar o actualizar comentario ─────────────────────────────────────────

function gh(cmd) {
  return execSync(`gh ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

function ghJson(cmd) {
  try { return JSON.parse(gh(cmd)); }
  catch { return null; }
}

// Buscar comentario previo del mismo workflow en este PR
let existingId = null;
try {
  const comments = ghJson(
    `api repos/${args.repo}/issues/${args.pr}/comments --paginate --jq '[.[] | {id, body}]'`
  );
  const prev = Array.isArray(comments)
    ? comments.find(c => typeof c.body === 'string' && c.body.startsWith(MARKER))
    : null;
  if (prev) existingId = prev.id;
} catch {
  // Si no se puede listar comentarios, seguir y crear uno nuevo
}

if (existingId) {
  // Actualizar comentario existente (evita spam en `synchronize`)
  try {
    const body = JSON.stringify({ body: comment });
    writeFileSync('/tmp/ai-review-patch.json', body, 'utf8');
    gh(`api repos/${args.repo}/issues/comments/${existingId} -X PATCH --input /tmp/ai-review-patch.json`);
    console.error(`✓ Comentario ${existingId} actualizado.`);
  } catch (e) {
    console.error(`⚠ No se pudo actualizar comentario ${existingId}: ${e.message}`);
    // Fallback: crear uno nuevo
    gh(`pr comment ${args.pr} --repo ${args.repo} --body-file ${COMMENT_FILE}`);
  }
} else {
  // Crear nuevo comentario
  gh(`pr comment ${args.pr} --repo ${args.repo} --body-file ${COMMENT_FILE}`);
  console.error('✓ Comentario creado.');
}

// ─── Output para GITHUB_OUTPUT ────────────────────────────────────────────────

console.log(`blocked=${blocked}`);
console.log(`errored=${errored}`);
process.exit(0);
