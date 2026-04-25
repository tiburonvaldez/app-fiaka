# CLAUDE.md — App de Gestión Financiera Familiar (Fiaka)

## Estado actual del proyecto
**Etapa:** Paso 1 completado
**Último paso completado:** Setup del monorepo — estructura completa + tipos + esquemas + migraciones + app mobile skeleton + onboarding + navegación + servicios + tests
**Próximo paso:** Paso 2 — Conectar Supabase real (crear proyecto, aplicar migraciones, configurar variables de entorno)

## Decisiones de arquitectura

### Stack confirmado
- **Frontend/Mobile:** React Native con Expo SDK 53 + Expo Router v5 (file-based routing)
- **Backend/DB:** Supabase (auth + PostgreSQL + storage + realtime + RLS)
- **Sincronización offline:** WatermelonDB (pendiente, paso 21)
- **Monorepo:** Turborepo
- **Lenguaje:** TypeScript estricto en todo el stack
- **Validación:** Zod en frontend y backend
- **Estado global:** Zustand
- **Gráficos:** Barras custom con RN primitivos en MVP; Victory Native disponible para gráficos complejos
- **Navegación:** Expo Router (file-based, similar a Next.js App Router)
- **IA (OCR y búsqueda):** claude-haiku-4-5-20251001 via Anthropic API
- **Admin:** Next.js 15 con App Router en /apps/admin (puerto 3001)

### Decisiones tomadas no cubiertas en el spec original
1. **Expo Router en lugar de React Navigation:** Expo Router v5 simplifica enormemente la navegación y el deep linking. Navegación por archivos igual que Next.js.
2. **Fuente Nunito:** Elegida por calidez + modernidad. Carga desde @expo-google-fonts/nunito.
3. **Sidebar modal en mobile:** En lugar de tab bar tradicional, sidebar colapsable con overlay para maximizar espacio de contenido.
4. **Gráficos custom en MVP:** Para velocidad de desarrollo inicial se implementan barras con primitivos de RN. Victory Native se integra en paso de polish.
5. **`export type *` syntax:** Requiere TypeScript ≥ 5.0 (ok, usamos 5.8).

## Estructura del monorepo
```
/apps
  /mobile          → React Native + Expo (iOS + Android + Web)
  /admin           → Panel de administración (Next.js 15)
/packages
  /shared          → tipos TypeScript, esquemas Zod, lógica de negocio, constantes
  /ui              → componentes compartidos (en construcción)
  /database        → tipos generados de Supabase, client factory
/supabase
  /migrations      → migraciones SQL (4 archivos)
  /functions       → Edge Functions (process-recurrents)
```

## Convenciones de código
- Nombres de archivos: PascalCase para componentes, camelCase para utilidades
- Imports absolutos con alias `@/` configurado
- Componentes: functional components con hooks, sin class components
- Estilos: StyleSheet de React Native, sin styled-components
- Nunca usar `any` en TypeScript
- Siempre validar con Zod antes de enviar al servidor
- Servicios en `/src/services/` — nunca hacer fetch directo desde componentes
- Stores en `/src/stores/` — un store por dominio
- `useTheme()` hook para todos los colores — nunca hardcodear colores

## Variables de entorno necesarias

### apps/mobile/.env
```
EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
EXPO_PUBLIC_ANTHROPIC_API_KEY=tu-anthropic-key
```

### apps/admin/.env
```
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_KEY=tu-service-role-key
NEXTAUTH_SECRET=secreto-seguro
```

## Comandos útiles
```bash
# Desarrollo
turbo dev                    # levantar todo

# Mobile
cd apps/mobile && npx expo start
npx expo start --ios
npx expo start --android
npx expo start --web

# Admin
cd apps/admin && npm run dev  # puerto 3001

# Base de datos
supabase start               # levantar Supabase local
supabase db push             # aplicar migraciones
supabase gen types typescript --local > packages/database/src/database.types.ts

# Tests
turbo test                   # todos los tests
cd packages/shared && npm test  # solo tests de shared

# Build
turbo build
```

## Migraciones Supabase (en orden)
1. `20260425000001_initial_schema.sql` — esquema completo de todas las tablas
2. `20260425000002_rls_policies.sql` — políticas RLS para todas las tablas
3. `20260425000003_seed_categories.sql` — categorías del sistema
4. `20260425000004_functions_triggers.sql` — funciones, triggers y RPCs

## Estado de implementación por paso

| Paso | Descripción | Estado |
|------|-------------|--------|
| 1 | Setup monorepo | ✅ Completo |
| 2 | Supabase (conectar proyecto real) | ⏳ Pendiente |
| 3 | Autenticación completa | 🟡 Base implementada |
| 4 | Onboarding | 🟡 Base implementada |
| 5 | Navegación/sidebar | 🟡 Base implementada |
| 6 | Categorías y métodos de pago | 🟡 Base implementada |
| 7 | Formulario de transacción | 🟡 Base implementada |
| 8 | Home | 🟡 Base implementada |
| 9 | Vista personal | 🟡 Base implementada |
| 10-24 | ... | ⏳ Pendiente |

## Lo que NO hacer
- No usar `any` en TypeScript
- No hardcodear credenciales ni API keys
- No hacer fetch directo desde componentes, siempre usar los servicios de `/src/services/`
- No borrar físicamente transacciones, siempre soft delete (campo `deleted_at`)
- No servir URLs de adjuntos directamente, siempre URLs firmadas de Supabase Storage
- No commitear archivos `.env`
- No usar console.log en código de producción

## Próximos pasos detallados (para siguiente sesión)

### Para conectar Supabase:
1. Crear proyecto en supabase.com
2. Copiar URL y anon key a `apps/mobile/.env`
3. Ejecutar `supabase link --project-ref TU_REF`
4. Ejecutar `supabase db push` para aplicar las 4 migraciones
5. Verificar en el dashboard que las tablas y RLS están activos
6. Ejecutar `supabase gen types typescript --local` y copiar output a `packages/database/src/database.types.ts`
7. Instalar dependencias: `npm install` en la raíz

### Para instalar y correr la app:
```bash
cd apps/mobile
npm install
npx expo install @expo-google-fonts/nunito  # instalar la fuente
npx expo start
```
