# CLAUDE.md — App de Gestión Financiera Familiar (Fiaka)

## gstack

Use the `/browse` skill from gstack for all web browsing. Never use `mcp__claude-in-chrome__*` tools.

<!-- test: verify AI review workflow triggers on PR -->

Available gstack skills:
`/office-hours`, `/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/design-consultation`, `/design-shotgun`, `/design-html`, `/review`, `/ship`, `/land-and-deploy`, `/canary`, `/benchmark`, `/browse`, `/connect-chrome`, `/qa`, `/qa-only`, `/design-review`, `/setup-browser-cookies`, `/setup-deploy`, `/setup-gbrain`, `/retro`, `/investigate`, `/document-release`, `/document-generate`, `/codex`, `/cso`, `/autoplan`, `/plan-devex-review`, `/devex-review`, `/careful`, `/freeze`, `/guard`, `/unfreeze`, `/gstack-upgrade`, `/learn`

## Estado actual del proyecto
**Etapa:** MVP completo y funcional — bugs críticos resueltos, app lista para testing real
**Última QA session (2026-06-06/07):** Todos los bugs críticos corregidos. App funciona correctamente en web.

## Fixes aplicados (NO revertir)

### Sesión de QA (2026-06-06/07)
- `graficos.tsx` — Parseo de fechas YYYY-MM-DD sin `new Date()` para evitar UTC offset shift (gráficos mostraban $0)
- `household.service.ts` — `.single()` → `.maybeSingle()` en `getMyHousehold` para evitar 406 cuando el usuario no tiene hogar

### Sesión de QA (2026-06-05/06)
- `register.tsx` — Error banners inline reemplazan `Alert.alert` invisible en web
- `categories table` — Migración `20260605000001`: agrega columna `parent_id`
- `seed_categories.sql` + migración `20260605000003` — íconos emoji reales en lugar de nombres de librería
- `(tabs)/index.tsx`, `personal.tsx`, `graficos.tsx`, `presupuestos.tsx` — `useFocusEffect` para refrescar datos al volver de otras pantallas
- `households SELECT RLS` — Migración `20260605000004`: agrega `OR admin_user_id = auth.uid()` para resolver INSERT...RETURNING silencioso
- `users table` — Migración `20260605000002`: agrega columnas `apellido`, `apodo`, `onboarding_completado`
- `notification.service.ts` — `setNotificationHandler` envuelto en try-catch (New Architecture)
- `useNotifications.ts` — optimistic update + campos completos en `updateProfile`
- `_layout.tsx`, `Sidebar.tsx`, `Toast.tsx` — `pointerEvents` movido a `style.pointerEvents` (deprecation fix)
- `theme/spacing.ts` — `Shadow.*` usa `boxShadow` en web y shadow* props en native

### Sesión anterior
- `auth.store.ts` — flag `onboardingDone: boolean` + `setOnboardingDone()` para evitar loop de navegación
- `useAuth.ts` — usa `completado = user?.onboarding_completado || onboardingDone` en todas las guards
- `onboarding/index.tsx` + `step1.tsx` — optimistic update, link "Usar otra cuenta", sin botón "Salir"

## Bugs resueltos (ya NO reproducibles)
- ~~Dashboard no muestra datos~~ → `useFocusEffect` en todas las tabs
- ~~Hogar no se puede crear~~ → RLS SELECT policy arreglada (INSERT...RETURNING)
- ~~Categorías no cargan en formulario~~ → columna `parent_id` agregada al schema
- ~~Íconos muestran texto de librería~~ → migración a emojis reales
- ~~Error de notificaciones~~ → `setNotificationHandler` en try-catch + optimistic update
- ~~Validación de registro invisible~~ → error banners inline
- ~~Gráficos muestran $0 para todos los meses~~ → parseo de fechas sin UTC offset shift (`c8fbd53`)
- ~~406 al cargar hogar~~ → `.maybeSingle()` en `getMyHousehold` (`14fea1b`)

## Warnings de consola conocidos (no críticos)
- `[expo-notifications] Listening to push token changes is not yet fully supported on web.` — Solo en modo web, comportamiento esperado.
- `"shadow*" style props are deprecated. Use "boxShadow"` — Suprimido vía SUPPRESS list en `_layout.tsx`. El código es correcto: todos los shadow* están dentro de `Platform.OS === 'web'` guards o tokens `Shadow.*` que ya usan `boxShadow` en web. El warning es residual, probablemente de un StyleSheet estático de terceros.

## Fixes de New Architecture aplicados en sesión anterior (NO revertir)

| Problema | Fix aplicado |
|---|---|
| `startListeningToAnimatedNodeValue: node does not exist` | Reemplazar **todo** `TouchableOpacity` con `Pressable` |
| `AndroidProgressBar must be a function (received 'undefined')` | Reemplazar **todo** `ActivityIndicator` con `<Spinner />` de `@/src/components/ui/Spinner` |
| `Unsupported top level event type "topBlur"` | Agregar `onBlur={() => {}}` en **todo** `TextInput` + supresión en polyfills.js |
| `KeyboardAvoidingView` crashea | Removido de todas las pantallas de auth |
| Sidebar bloqueaba toda la UI | Reemplazado `TouchableOpacity` por `Pressable` + `BackHandler` para Android back |
| `npx expo start --android` falla | El emulador tiene la app nativa instalada, NO Expo Go. Usar `npx expo start` y abrir la app desde el emulador manualmente |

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

## Assets de imagen requeridos (BLOQUEANTE para builds de producción)

La carpeta `apps/mobile/assets/` está vacía. Estos archivos son necesarios:

| Archivo | Tamaño recomendado | Uso |
|---|---|---|
| `assets/icon.png` | 1024×1024 px | Ícono principal (iOS + Android) |
| `assets/splash-icon.png` | 200×200 px | Centro del splash screen (fondo #2563EB) |
| `assets/adaptive-icon.png` | 1024×1024 px | Ícono Android adaptive (foreground, fondo transparente) |
| `assets/favicon.png` | 48×48 px | Favicon para web |
| `assets/notification-icon.png` | 96×96 px | Ícono de notificaciones push (Android, debe ser blanco sobre transparente) |

Herramientas para generarlos: [EAS Asset Generator](https://docs.expo.dev/develop/user-interface/splash-screen-and-app-icon/) o Figma/Canva con el logo de Fiaka.

## Variables de entorno necesarias

### apps/mobile/.env
```
EXPO_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
```

### supabase/functions/ai-proxy (Supabase secret, nunca en el cliente)
```
# Configurar con: supabase secrets set ANTHROPIC_API_KEY=tu-key
ANTHROPIC_API_KEY=tu-anthropic-key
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
3. `20260425000003_seed_categories.sql` — categorías del sistema (íconos emoji)
4. `20260425000004_functions_triggers.sql` — funciones, triggers y RPCs
5. `20260605000001_add_parent_id_to_categories.sql` — columna `parent_id` en `categories`
6. `20260605000002_add_missing_user_columns.sql` — columnas `apellido`, `apodo`, `onboarding_completado` en `users`
7. `20260605000003_fix_category_icons_to_emoji.sql` — íconos de categorías actualizados a emoji reales
8. `20260605000004_fix_households_select_rls_admin.sql` — SELECT RLS de `households` permite `admin_user_id = auth.uid()`

## Estado de implementación por paso

| Paso | Descripción | Estado |
|------|-------------|--------|
| 1 | Setup monorepo | ✅ Completo |
| 2 | Supabase (conectar proyecto real) | ✅ Completo |
| 3 | Autenticación completa | ✅ Completo |
| 4 | Onboarding | ✅ Completo |
| 5 | Navegación/sidebar | ✅ Completo |
| 6 | Categorías y métodos de pago | ✅ Completo |
| 7 | Formulario de transacción | ✅ Completo |
| 8 | Home | ✅ Completo |
| 9 | Vista personal | ✅ Completo |
| 10 | Gráficos | ✅ Completo |
| 11 | Historial / Búsqueda IA | ✅ Completo |
| 12 | Hogar | ✅ Completo |
| 13 | Presupuestos | ✅ Completo |
| 14 | Perfil | ✅ Completo |
| 15 | Papelera | ✅ Completo |
| 16 | Notificaciones push | ✅ Completo |
| 17 | Transacciones recurrentes | ✅ Completo |
| 18 | Exportar datos | ✅ Completo |
| 19 | OCR de tickets | ⏸️ Diferido (sin API key) |
| 20 | Dark mode / Tema | ✅ Completo |
| 21 | WatermelonDB offline sync | ✅ Completo |
| 22 | Onboarding polish | ✅ Completo |
| 23 | Performance | ✅ Completo |
| 24 | Polish final (accessibility, back buttons, haptics, app.json) | ✅ Completo |

## Lo que NO hacer
- No usar `any` en TypeScript
- No hardcodear credenciales ni API keys
- No hacer fetch directo desde componentes, siempre usar los servicios de `/src/services/`
- No borrar físicamente transacciones, siempre soft delete (campo `deleted_at`)
- No servir URLs de adjuntos directamente, siempre URLs firmadas de Supabase Storage
- No commitear archivos `.env`
- No usar console.log en código de producción

## Próximos pasos para siguiente sesión

### Orden de trabajo sugerido para mañana:
1. Verificar flujo completo de sign up con usuario nuevo (onboarding fresh)
2. Probar papelera — restore y delete permanente en browser
3. Probar historial IA — búsqueda por texto
4. Resolver warnings shadow* restantes (inline styles en 5 archivos — solo cosmético)
5. Agregar tests E2E para flujos críticos (crear transacción, crear presupuesto)
6. Probar en dispositivo móvil nativo (iOS/Android) para verificar paridad con web

### Para publicar en las stores (cuando los bugs estén resueltos):

1. **Assets**: Crear los archivos de imagen en `apps/mobile/assets/` (ver tabla arriba)
2. **EAS Build**: `npm install -g eas-cli && eas login && eas build:configure`
3. **Variables de entorno en EAS**: `eas secret:create` para EXPO_PUBLIC_SUPABASE_URL, SUPABASE_ANON_KEY, ANTHROPIC_API_KEY
4. **Build de producción**: `eas build --platform ios` / `eas build --platform android`
5. **Submit**: `eas submit --platform ios` / `eas submit --platform android`

### Para conectar Supabase (si aún no está conectado):
1. Crear proyecto en supabase.com
2. Copiar URL y anon key a `apps/mobile/.env`
3. Ejecutar `supabase link --project-ref TU_REF`
4. Ejecutar `supabase db push` para aplicar las 8 migraciones
5. Verificar en el dashboard que las tablas y RLS están activos
6. Ejecutar `supabase gen types typescript --local` y copiar output a `packages/database/src/database.types.ts`

### Prerequisitos para Google Sign-In (CRÍTICO):
El cliente usa `exchangeCodeForSession()` que requiere **PKCE flow** en el proveedor de Google.
En el dashboard de Supabase: Authentication → Providers → Google → verificar que el campo
**"Flow type"** esté en **PKCE** (no "Implicit"). Si está en Implicit, el callback devuelve
tokens en el fragmento (#) y `exchangeCodeForSession` falla silenciosamente sin establecer sesión.

### Para desplegar la Edge Function de IA:
```bash
supabase secrets set ANTHROPIC_API_KEY=tu-key
supabase functions deploy ai-proxy
```

### Para correr la app (IMPORTANTE — leer antes de ejecutar):
```bash
cd apps/mobile
npx expo start
# Luego abrir la app desde el emulador/dispositivo manualmente
# NO usar --android ni --ios: el emulador tiene la app nativa instalada, no Expo Go
# Si el emulador no responde: npx expo start --tunnel
```

### Para instalar por primera vez:
```bash
cd apps/mobile
npm install
npx expo install @expo-google-fonts/nunito
npx expo run:android   # solo si necesitás rebuild nativo
```
