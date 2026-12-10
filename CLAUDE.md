# CLAUDE.md — App de Gestión Financiera Familiar (Fiaka)

## gstack

Use the `/browse` skill from gstack for all web browsing. Never use `mcp__claude-in-chrome__*` tools.

<!-- test: verify AI review workflow triggers on PR -->

Available gstack skills:
`/office-hours`, `/plan-ceo-review`, `/plan-eng-review`, `/plan-design-review`, `/design-consultation`, `/design-shotgun`, `/design-html`, `/review`, `/ship`, `/land-and-deploy`, `/canary`, `/benchmark`, `/browse`, `/connect-chrome`, `/qa`, `/qa-only`, `/design-review`, `/setup-browser-cookies`, `/setup-deploy`, `/setup-gbrain`, `/retro`, `/investigate`, `/document-release`, `/document-generate`, `/codex`, `/cso`, `/autoplan`, `/plan-devex-review`, `/devex-review`, `/careful`, `/freeze`, `/guard`, `/unfreeze`, `/gstack-upgrade`, `/learn`

## Estado actual del proyecto
**Etapa (2026-10-14):** MVP completo y probado en el Samsung A14. Hechos los pasos 1 (seguridad de Supabase), 3 (QA en dispositivo: auth, Google, huella, cámara, exportar) y 4 (limpieza: **TypeScript en 0 errores**, mantenerlo así). Sigue el **paso 5: APK de release firmado** — hoy el build release se firma con `debug.keystore`. Ver "Próximos pasos" al final.
**Base local (WatermelonDB):** existe el código (`src/db`, `sync.service.ts`) pero la app NO la usa: la sincronización está oculta y ninguna pantalla lee de ahí (los métodos `*Local` de `TransactionsService` consultan Supabase). No asumir que hay caché offline.
**Etapa anterior:** MVP completo y funcional — bugs críticos resueltos, app lista para testing real
**Última QA session (2026-06-06/07):** Todos los bugs críticos corregidos. App funciona correctamente en web.
**Build nativo Android (2026-07-28):** Primera vez que la app corre en un dispositivo físico (Samsung Galaxy A14 5G) sin crashear — ver "Sesión de build nativo Android" abajo.
**QA en vivo + rediseño (2026-07-28/30):** Pase completo sobre el dispositivo físico guiado por `Fiaka_APP_V1.2.docx` — bugs críticos resueltos, Home/tab bar/sidebar/onboarding rediseñados, edición de transacciones agregada. Ver "Sesión de QA + rediseño en dispositivo" abajo. Queda pendiente: rediseño de Gráficos, blur en tab bar, y varios ítems menores listados ahí.

## Fixes aplicados (NO revertir)

### Sesión de build nativo Android (2026-07-28)
- **`patches/@react-navigation+native-stack+7.14.12.patch`** (vía `patch-package`, `postinstall` en `package.json` raíz) — Neutraliza `onHeaderHeightChange` (forzado a `undefined`) en `NativeStackView.native.js`. Bajo RN 0.81.5 + React 19 + Fabric, el `Animated.event(...)` que esa librería construye para trackear la altura del header crashea con `Expected onHeaderHeightChange listener to be a function`. Fiaka nunca usa `useHeaderHeight` (siempre `headerShown: false`), así que es seguro.
- **`apps/mobile/src/polyfills.js`** — Eliminado el bloque "Fix 1" (`__FUSEBOX_REACT_DEVTOOLS_DISPATCHER__` / `__REACT_DEVTOOLS_GLOBAL_HOOK__`). Era un workaround de una versión vieja de RN/Expo; bajo RN 0.81.5 choca con `setUpFuseboxReactDevToolsDispatcher.js` (que define ese global como `configurable:false, writable:false`) y provoca `TypeError: property is not writable`, tumbando la carga de `_layout.tsx`.
- **`apps/mobile/metro.config.js`** — `FORCE_FROM_MOBILE` ahora incluye `'react-native'` (antes solo `react-native-screens`/`react-native-safe-area-context`). Causa: quedó una copia duplicada y vieja de `react-native@0.79.6` en la raíz del monorepo (previa a la migración a SDK 54). `react-native-gesture-handler` solo existe en la raíz (nunca se hoisteó a `apps/mobile`), así que sus imports internos de `react-native` resolvían contra esa copia vieja — dos runtimes de RN corriendo a la vez, cada uno pisando el mismo global no configurable. Si en el futuro aparecen crashes similares de "property is not writable" o dobles inicializaciones, sospechar primero de otro paquete hoisteado solo en la raíz.

### Metro se cae después de cada build nativo (Windows) — 2026-07-30
Síntoma: el dev server muere solo y la app queda clavada en el splash. En el log de Metro:
`Error: UNKNOWN: unknown error, lstat '...\node_modules\expo-constants\android\build\generated\assets\expo-constants\?\...'`
Causa: Gradle deja artefactos dentro de los `android/build` de los propios `node_modules`, y en Windows algunos de esos paths salen con un `?` (nombre inválido). El watcher de Metro hace `lstat` sobre ellos y explota, tumbando el server.
Fix aplicado: `config.resolver.blockList` en `apps/mobile/metro.config.js` excluyendo `android/build`, `android/.cxx`, `android/.gradle` e `ios/build`. Nada de eso hace falta para el bundle de JS.
Si vuelve a pasar, revisar que el `blockList` siga ahí antes de buscar otra causa.

### Sesión de QA + rediseño en dispositivo (2026-07-28/30)
Pase completo de QA en vivo sobre el Samsung Galaxy A14 5G, guiado por `Fiaka_APP_V1.2.docx`. Bugs críticos, rediseño de Home/tab bar/sidebar/onboarding, y feature de edición de transacciones.

**Bugs críticos:**
- `(tabs)/_layout.tsx` — el overlay oscuro del FAB se renderizaba DESPUÉS de `<CustomTabBar />`, interceptando todos los taps del FAB. Reordenado para que el overlay vaya antes.
- `(tabs)/index.tsx` — el toggle Personal/Hogar no releía datos al cambiar de contexto; `loadData()` ahora rama sobre `isHouseholdContext`.
- `transaction/[id].tsx` — el detalle de transacción no abría por un `select('payment_methods(nombre, icono)')` con una columna (`icono`) que no existe en esa tabla (solo tiene `nombre`/`tipo`). No era un problema de RLS.
- `useAuth.ts` — bug de arquitectura: el flag local de onboarding en AsyncStorage pisaba la verdad del servidor (`users.onboarding_completado`) de forma incondicional. Un dispositivo que ya completó onboarding una vez lo saltaba para siempre aunque el servidor dijera lo contrario. Ahora el AsyncStorage solo se usa como fallback si el fetch del perfil falla.
- `categories/index.tsx` — la lista de categorías se veía rota (bandas apiladas en vez de filas) porque `CategoryRow` referenciaba `styles.catRow` directamente, pero `styles` es una función (`(colors) => StyleSheet.create(...)`), no el objeto ya resuelto. Se resuelve con `useMemo(() => styles(colors), [colors])` dentro del componente.
- Notificaciones: la campanita no llevaba a ningún lado — se creó `app/notifications.tsx` (stub) y se conectó.

**Rediseño de Home (`(tabs)/index.tsx`):**
- Reemplazado el gráfico de barras "Últimos 6 meses" por un slider de 2 páginas con donas SVG animadas: "Egresos por categoría" e "Ingresos por categoría" (usa `react-native-svg`, agregado a `FORCE_FROM_MOBILE` en `metro.config.js` por el mismo problema de hoisting documentado arriba).
- Carrusel de insights con dots de paginación; incluye una tarjeta de proyección ("A este ritmo vas a gastar $X") a partir del día 3 del mes.
- Promedio diario de gasto debajo de la dona de egresos.
- Formato de montos con "." de miles en los inputs.

**Tab bar y navegación (`CustomTabBar.tsx`, `(tabs)/_layout.tsx`):**
- Rediseño completo: solo íconos (sin texto), barra e íconos más grandes, indicador deslizante (en vez de un punto por tab) que se anima entre posiciones, FAB central elevado con halo. Iterado varias veces sobre tamaño/posición del FAB hasta quedar centrado — fórmula final: `marginTop: -(ISLAND_HEIGHT/2)` con `FAB_SIZE=62 < ISLAND_HEIGHT=68` (sin offsets manuales "a ojo").
- Swipe entre tabs (Inicio↔Movimientos↔Hogar↔Presupuestos, salteando el FAB) vía `Gesture.Pan()` en `_layout.tsx`.
- **`src/utils/swipeExclusionZones.ts`** (nuevo) — el gesto de swipe-entre-tabs competía con los ScrollViews horizontales internos (carrusel de insights, slider de donas) y te mandaba a otra pestaña en vez de pasar de tarjeta. Se resuelve con un shared value de Reanimated (`makeMutable`, no un objeto JS plano — necesita sincronizarse entre el JS thread que mide el layout y el UI thread donde corre el gesture worklet) que guarda las zonas de exclusión registradas por cada carrusel; el gesto de swipe llama `stateManager.fail()` en `onTouchesDown` si el toque arranca dentro de una zona registrada. Cualquier ScrollView horizontal nuevo dentro de un tab debe registrar su rect con `registerSwipeExclusionZone` al montar y desregistrarlo al desmontar, o el swipe de tabs se lo va a robar.

**Sidebar (`Sidebar.tsx`):**
- Reescrito de `Animated` legacy a `react-native-reanimated`. Primera versión con spring + entrada escalonada por item fue rechazada ("muy malo, nefasto"); versión final es un simple `withTiming` slide, sin animación por item.
- "Ajustes" separado del resto de la nav, agrupado justo arriba del toggle de modo oscuro.

**Onboarding:**
- Nuevo paso `onboarding/step-categorias.tsx` reemplaza el viejo `step-finance.tsx` (preguntaba sueldo, eliminado por pedido explícito): multi-select de categorías existentes + creación de categorías propias, y setup de presupuestos (solo si el usuario tiene hogar, porque `budgets` es household-scoped).
- Tutorial (`step-tutorial.tsx`) reescrito para usar capturas reales de la app (`assets/onboarding/*.png`) en vez de mockups fake hardcodeados.
  - **Pendiente:** esas capturas tienen datos reales de la cuenta de test (ej. "Sueldo $1.200.000", "Netflix") — hay que reemplazarlas por contenido genérico/anonimizado antes de mostrarlo a usuarios reales.

**Transacciones:**
- Se puede editar una transacción existente (antes solo se podía borrar y crear de nuevo) — `transaction/new.tsx` acepta `?id=` y precarga los datos; `TransactionsService.update()` ya existía pero no se usaba desde el form.

**Segunda pasada — barrido completo del Word doc (2026-07-30), sin dispositivo conectado desde la mitad en adelante:**
- **`src/utils/notify.ts`** (nuevo) — `notifyError/notifySuccess/notifyInfo`, wrappers de `useToastStore`. Se reemplazaron TODOS los `Alert.alert` del sistema restantes (~15 archivos) por esto o por `ConfirmDialog` según si era un aviso simple o una confirmación con botones. Los que tenían doble confirmación (eliminar cuenta en `perfil.tsx`) quedaron como dos `ConfirmDialog` encadenados para preservar la fricción original.
- **`personal.tsx` (Movimientos)** — header propio con botón hamburguesa (antes no tenía forma de abrir el sidebar) y margen corregido. **`historial.tsx` (búsqueda IA)** — se le agregó botón "Volver" (no tenía ninguna forma de salir).
- **Bug propio que casi se cuela**: `personal.tsx` y `ajustes.tsx` están dentro de `app/(tabs)/`, así que `(tabs)/_layout.tsx` YA les aplica `paddingTop: insets.top` a través del wrapper del `<Slot/>`. Un primer intento de arreglar el margen usando `insets.top + 24` DENTRO de esas pantallas contaba el safe-area dos veces. El patrón correcto para pantallas dentro de `(tabs)/` es un `Spacing[N]` plano (así lo hacen `hogar.tsx`/`presupuestos.tsx`/`papelera.tsx`); pantallas FUERA de `(tabs)/` (`categories`, `payment-methods`, `recurring`, `transaction/*`) sí necesitan `insets.top + N` porque no tienen ese padre.
- **`src/components/ui/DonutChart.tsx`** (nuevo) — se extrajo la dona SVG animada que estaba duplicada en Home a un componente compartido (`DonutChart` + `DONUT_COLORS`), ahora la usan tanto Home como Gráficos. Acepta `color` por slice (usa el color propio de cada categoría en vez de la paleta genérica, así los segmentos coinciden con los puntos de la leyenda).
- **`graficos.tsx` — rediseño**: toggle Ambos/Ingresos/Egresos para el gráfico de barras, insight de "pico de gasto" (mes con más egresos de los últimos 6) y de proyección de fin de mes, dona SVG arriba de la lista de categorías (antes solo tenía barras horizontales), margen superior corregido.
- **`CustomTabBar.tsx` — blur real** (`expo-blur`, recién instalado — **requiere rebuild nativo, no se pudo probar en dispositivo**): el pill ahora usa `BlurView` en vez de un `View` semi-opaco. Al agregarle `overflow:'hidden'` para que el blur respete el borde redondeado, el FAB (que sobresale del pill a propósito vía `marginTop` negativo) se hubiera cortado — se sacó del contenedor con blur y se renderiza como hermano absoluto por encima (`fabWrap`), con un spacer invisible (`fabSpacer`) ocupando su lugar en la fila para no romper el layout de los tabs.
- **Transición Personal↔Hogar en Home** — crossfade sutil (`contextSwitchOpacity`, dip a 0.35 y vuelta) en todo el contenido que depende de `isHouseholdContext` al cambiar de contexto.
- **`app.json`** — `splash.backgroundColor` y `android.adaptiveIcon.backgroundColor` estaban en `#2563EB` (azul de una paleta vieja, ni siquiera coincide con `primaryColor`); se actualizaron a la paleta actual (`#FAF7F2` / `#1F5B3A`). El splash real "más elaborado" que pide el doc sigue bloqueado por la falta de assets de marca (ver tabla de assets faltantes más abajo).
- **`supabase/migrations/20260730000001_seed_default_payment_methods.sql`** — trigger que siembra "Efectivo" y "Débito" al crear un usuario nuevo (aplicada directamente vía MCP). `payment_methods.user_id` es `NOT NULL`, así que a diferencia de categorías no se puede sembrar como filas globales `es_sistema`.
- **Verificado con `npx tsc --noEmit`** después de cada tanda de cambios — cero errores nuevos introducidos (se comparó contra el baseline de errores preexistentes del repo, que no se tocó).

**Dos bugs propios detectados al verificar en pantalla (2026-07-30, tarde) — ambos introducidos por los cambios de arriba:**
- **Espaciado colapsado en Home ("está todo amontonado")**: `content` del ScrollView usa `gap: 20`, que en flexbox solo separa **hijos directos**. Al envolver balance/tarjetas/carrusel/presupuestos/movimientos/gráficos en un único `<Animated.View>` para animar la transición Personal↔Hogar, esas 6 secciones pasaron a ser un solo hijo y perdieron ~120px de aire de golpe. **Regla: si envolvés varias secciones de un contenedor con `gap`, el wrapper tiene que repetir ese `gap`.**
- **`makeMutable` de Reanimated NO es leer-modificar-escribir seguro desde el hilo JS**: `registerSwipeExclusionZone` hacía `zones.value = [...zones.value.filter(...), nuevo]`. Al escribir `.value` y releerlo en la misma tanda sincrónica, **todavía devuelve el valor anterior**, así que registrar dos zonas seguidas (insights y el slider de gráficos, que se miden juntos) hacía que la segunda pisara a la primera — el carrusel de insights quedó permanentemente sin zona y el swipe entre pestañas se lo robaba. Arreglado con un `Record` de JS plano como fuente de verdad y el shared value como espejo que se publica entero (`publish()`). **Nunca hagas read-modify-write sobre un shared value; mantené el estado en JS y empujá el resultado completo.**
- Además, las zonas guardan coordenadas absolutas de pantalla, así que hay que **re-medirlas en el `onScroll` del ScrollView** (throttle 80ms): `onLayout` no se dispara al desplazarse y la zona queda desfasada apenas scrolleás. Esto hizo que el bug fuera invisible en la primera verificación, hecha con la pantalla recién abierta arriba de todo.
- `graficos.tsx`: el selector de 3 opciones compartía fila con el título y lo partía en dos líneas ("Últimos 6 / meses"); ahora el título va solo y el toggle ocupa el ancho completo debajo, en tercios iguales.

**Auditoría visual de espaciado, pantalla por pantalla (2026-07-30, noche):**
Convención de margen superior que quedó unificada en **48px** en toda la app:
- Pantallas **dentro** de `app/(tabs)/`: `paddingTop: Spacing[12]` a secas — `(tabs)/_layout.tsx` ya aplica `insets.top` en el wrapper del `<Slot/>`. Sumar `insets.top` acá lo cuenta dos veces.
- Pantallas **fuera** de `(tabs)/` (stack): `paddingTop: insets.top + 48`, porque no tienen ese padre.

Corregidas en esta pasada: `export.tsx` (no tenía margen superior **ni** `useSafeAreaInsets` — el encabezado arrancaba pegado al borde, el peor caso), `(tabs)/perfil.tsx` (la tarjeta verde tocaba la barra de estado), `recurring.tsx` (`+16`), `payment-methods/index.tsx` (`+24`) y `notifications.tsx` (`+12`, y además el "← Volver" se partía en dos líneas por un `backBtn: { width: 60 }` insuficiente → 90, y el spacer del otro extremo ahora usa el mismo estilo para que el título quede realmente centrado).
- **Ojo con `payment-methods/index.tsx`**: el título va centrado con un `View` absoluto cuyo `top` debe coincidir con el `paddingTop` del header. Si cambiás uno sin el otro, el título se descentra verticalmente.
- Revisadas y OK sin tocar: Hogar, Presupuestos, Búsqueda IA, Categorías, Papelera, Ajustes, Movimientos.

**Dos hallazgos NO de espaciado — ya resueltos:**
- `payment_methods`: el trigger de seed solo dispara en `INSERT` de usuarios nuevos, así que las cuentas ya existentes se quedaban sin métodos. **Backfill aplicado** (insert de "Efectivo"/"Débito" para todo usuario sin ninguno). Si en el futuro se agrega otro método por defecto, hay que hacer trigger **y** backfill.
- `recurring.tsx` — "Mensual · día" sin número. **Mi primer diagnóstico fue incorrecto**: anoté que era un string vacío colándose por el `??`, pero al consultar la base los cinco registros tenían `dia_del_mes` válido (7, 7, 8, 9, 29), y un render de debug confirmó `typeof dia === 'number'`, valor `7`. La causa real era de layout: el texto compartía la fila `metaRow` (`flexWrap`) con las etiquetas de categoría y estado, se aplastaba y el número quedaba recortado — por eso fallaba justo en las filas con día 7 y no en las de 8/9/29, que resolvían distinto el reparto de ancho. `flexShrink: 0` no alcanzó; la solución fue **sacar la línea de recurrencia a su propio renglón**, con el ancho completo. Lección: antes de culpar al dato, verificar el dato.

**Pendiente real (necesita el dispositivo para verificar o iterar):**
- **Verificar visualmente todo lo de esta segunda pasada** — el celular se bloqueó/desconectó a mitad de sesión y no se pudo volver a probar en pantalla. Nada de esto se vio corriendo.
- **Rebuild nativo pendiente** para que el blur de la tab bar funcione (`expo-blur` tiene código nativo, como `react-native-svg` en su momento).
- Ítem #16 del pase de QA (animación de navegación entre pantallas, "ruido" al tocar "ingresos") — no se tocó: es un glitch puntual que hay que reproducir en vivo, no algo para adivinar sin poder ver la pantalla.
- Mensaje de "con quién se divide el gasto" al elegir Hogar — implementado en `transaction/new.tsx`, pero no verificado en pantalla.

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

## Spec: tarjetas de crédito, cuotas y recurrencia (definido con el usuario, 2026-07-30)

Decisiones cerradas vía cuestionario. **No re-preguntar esto**, ya está resuelto.

### Tarjetas de crédito
- Se cargan **dentro de Métodos de pago** (al elegir tipo `credito` se despliegan los campos extra), no en una sección aparte.
- Campos: **banco**, **marca** (Visa/Master/Amex), **día de cierre**, **día de vencimiento**, **límite**. Explícitamente **NO** se guardan los últimos 4 dígitos ni ningún dato de tarjeta real.
- **Color automático según el banco** (Santander rojo, Galicia naranja, etc.). Como el usuario tiene varias tarjetas del mismo banco, el **alias es obligatorio** ("Visa sueldo" vs "Visa gastos") — es lo que las distingue, no el color.
- Alerta de límite con **porcentaje configurable por el usuario** (no fijo en 80% como los presupuestos).
- Pantalla propia de tarjeta con **resumen del mes + cuotas pendientes**.

### Cuotas
- **El mes muestra la CUOTA, no el total.** Comprar $1.200.000 en 12 impacta $100.000 en cada mes; la deuda total se ve aparte. Esta es la decisión central: mostrar el total deformaría promedios, proyecciones y presupuestos.
- Carga: **monto total + cantidad de cuotas**, la app divide. Selector con **botones rápidos 3/6/12 + "otra"**.
- Interés: **switch "sin interés"**; si tiene interés se carga el **monto de cada cuota** (lo que dice el ticket/posnet), no la tasa ni el total. Fiaka calcula `monto_final = monto de cada cuota × cantidad de cuotas` en `transaction/new.tsx` y lo persiste como total ya calculado (no se recalcula en cada pantalla), pero el usuario nunca tipea la tasa ni el total a mano. **Historial de la decisión** (2026-09-12, revierte 2026-07-30): primero se pedía el precio final ("muy tedioso, no siempre al alcance") → se cambió a tasa anual (TNA/CFT) → se volvió a cambiar porque tampoco nadie tiene la tasa a mano al comprar, mientras que el monto por cuota es literalmente lo que imprime el posnet. Se sacó `installmentFromAnnualRate` (sistema francés) del todo — ya no hace falta, `financedTotal`/`buildInstallmentPlan` solo usan `montoFinal`.
- **Se respeta la fecha de cierre real** para decidir a qué CICLO pertenece cada compra (comprar el 28 con cierre el 25 → ciclo siguiente). Pero el mes que Fiaka le asigna a cada cuota es el del **VENCIMIENTO**, no el del cierre — cambiado a pedido del usuario tras explicarle la mecánica: contar el gasto en el mes del cierre desalinea el balance y los presupuestos, porque ahí todavía no salió la plata de verdad. Lógica en `dueMonthOffset()` (`packages/shared/src/utils/installments.ts`): si el día de vencimiento es MENOR que el de cierre (caso típico, ej. cierre 25/vence 10), el pago cae al mes siguiente del cierre; si es mayor o igual, cae en el mismo mes.
- En las listas, cada cuota se marca con una **etiqueta de progreso "3/12"**.
- **Pagar el resumen NO suma gasto**: las cuotas ya son el gasto, el pago solo se marca. Evita contar dos veces la misma plata.

### Recurrencia (rehacer de raíz)
- Hoy es *una fila con un flag* y "Registrar pago" crea una copia suelta → la original queda "Vencida" para siempre y no hay historial. Se reemplaza por **plantilla + ocurrencias con estado** (pendiente / pagada / omitida).
- Al llegar la fecha, la ocurrencia se crea **pendiente y el usuario confirma**. Una pendiente **no debe contar** en los totales hasta confirmarse.
- **Mensual es el caso principal**; anual queda como opción secundaria (hay una recurrente anual ya cargada, no romperla).

### Nota de implementación (decidido al analizar el código existente)
Las cuotas conviene materializarlas como **una transacción por cuota** (con `installment_plan_id` + `cuota_numero`), no como una tabla aparte que haya que sumar por separado: todas las agregaciones existentes (`getMonthSummary`, `getCategoryBreakdown`, presupuestos, gráficos) leen de `transactions`, así que de esta forma funcionan sin tocarlas. Las **ocurrencias de recurrencia sí van en tabla propia**, porque una pendiente no debe impactar los totales hasta que se confirme (recién ahí se crea la transacción).

**Orden acordado:** primero tarjetas + cuotas, después recurrencia.

## Spec: pestañas de cuentas en Inicio, estilo Mercado Pago (definido con el usuario, 2026-10-02)

Prototipo aprobado: https://claude.ai/artifact/M1MWovAE4GrkZvEKkKxSeZ (v2, réplica casi exacta del Inicio de MP con la paleta de Fiaka). **No re-preguntar estas decisiones.**
- Pestañas: **Total · Efectivo · Bancos · Ahorros**. Efectivo va **aparte** (decisión explícita). Cuentas y Tarjetas se unieron en **Bancos** ("era repetitivo"): el número grande es el saldo de las cuentas; las tarjetas van en la línea de abajo ("Tarjetas: $X a pagar el…") y en el carrusel, después de las cuentas. "Reservas" se renombró **Ahorros** (el id interno sigue siendo `reservas`).
- **Dólares queda afuera de esta versión** — se hará después como un paquete propio y más completo (moneda en métodos de pago, cotización, etc.). Igual hay que arreglar que `getMonthSummary` mezcla monedas: los totales en pesos deben filtrar `moneda = 'ARS'`.
- Cada pestaña muestra el **saldo** de esas cuentas + lo que entró/salió en el mes.
- **El ahorro es egreso** y sigue contando como gasto. No proponer cambiarlo.
- **Todo movimiento tiene que tener método de pago** (obligatorio). Hay que resolver los movimientos viejos que no lo tienen.
- **Total = efectivo + cuentas, SIN ahorros ni objetivos** (2026-10-15: el usuario revirtió el cambio del 2026-10-14 que sumaba los ahorros). Las tarjetas tampoco se restan ni se suman al número grande.
- **Modo Hogar**: el hogar no tiene cuentas propias → en vez de saldos muestra lo gastado por el hogar en el mes (total y por persona).
- Datos del usuario reseteados el 2026-10-02 para arrancar limpio con esta versión (respaldo en `C:\Users\valde\fiaka-backups\fiaka-backup-2026-10-02.json`, fuera del repo).
- **Fase 1 hecha (2026-10-02)** — migración `20261002000001_account_balances.sql` (aplicada vía MCP):
  - `payment_methods.saldo_inicial` (en tarjetas = deuda inicial) y `payment_methods.archivado`. Los métodos **se archivan, nunca se borran** (`PaymentMethodService.archive`): borrar uno arrastraba en cascada sus planes de cuotas.
  - `transactions.payment_method_id` **NOT NULL** con FK `ON DELETE RESTRICT`. Zod lo exige ("Elegí un método de pago"); el form preselecciona `?metodo=` → último usado (AsyncStorage `fiaka_last_payment_method`) → Efectivo.
  - Tabla `transfers` (cuentas propias: cajero, pasar a MP, **pagar el resumen** = destino tarjeta). No es ingreso ni egreso → ninguna agregación sobre `transactions` la cuenta. Servicio: `AccountsService`.
  - "Ajustar saldo" = mover `saldo_inicial` por la diferencia (`PaymentMethodService.adjustBalance`), sin crear movimientos.
  - RPC `get_account_balances()` → saldo por cuenta, movimiento del mes, y para tarjetas `deuda_total` / `a_pagar_proximo` / `proximo_vencimiento` (las compras con tarjeta se guardan con fecha de vencimiento). Probada con datos simulados y rollback.
  - `confirm_recurring_occurrence` usa el método de la plantilla si es de quien confirma; si no, su Efectivo.
  - `getMonthSummary` / `getHouseholdMonthSummary` / `getCategoryBreakdown` filtran `moneda = 'ARS'`.
- **Fase 2 — decisiones del usuario al probar (2026-10-02):**
  - **No hay sección/pantalla de transferencias** ("eso no estaba antes, no me gusta"). Se borró `app/transfer.tsx` y el acceso "Transferir". La tabla `transfers` queda SOLO como mecanismo interno de "Ya pagué" (pestaña Tarjetas → `PayCardModal`: monto + con qué cuenta lo pagaste). No volver a exponer transferencias sin preguntar.
  - **No copiar MP al pie de la letra.** Íconos de ingreso/egreso = los de Fiaka (`arrow-up` / `arrow-down`, como el FAB), no los de MP.
  - Sin curvitas invertidas entre pestaña y tarjeta (se veían "flotando") y sin sombra en la tarjeta (en Android dejaba una línea oscura entre pestaña y tarjeta).
  - Onboarding: sin paso de moneda (solo pesos por ahora); tutorial con ilustraciones hechas con la UI (`src/components/onboarding/TutorialVisuals.tsx`), las capturas reales se borraron.
- **Alcance real del pedido (aclarado por el usuario, 2026-10-06):** lo único que se quería de MP era **la manera de mostrar el total y las pestañas por tipo de dinero**. NO copiar MP en el resto. Se revirtió a como estaba antes:
  - Encabezado: hamburguesa animada + campanita + avatar cuadrado, y saludo **"BUENOS DÍAS" + nombre grande** (nada de "Hola, nombre"). Queda en blanco sobre el verde.
  - Carrusel de tarjetas de crédito con **puntitos y el "+"** de "Agregar tarjeta", etiqueta **"PRÓXIMO RESUMEN · MES"** con `InstallmentsService.getNextStatementTotal`, siempre visible en su lugar de antes.
  - **"ÚLTIMOS MOVIMIENTOS"** con el diseño de antes (sin filtrar por pestaña), y "Pendientes de confirmar" debajo de las tarjetas, como antes.
  - Consejos: ahora rotan (2 por día de una lista) para que el carrusel no quede con uno solo.
  - Antes de cambiar algo fuera de lo pedido, **preguntar**.
- **Formulario de movimiento: EN BLOQUES (2026-10-10, el usuario lo pidió de vuelta: "como lo habías hecho la vez anterior, separado en bloques").** Fondo **liso** (crema de la app; sin `GlassBackdrop`: sus manchas de color hacían un "aura" detrás del botón Guardar y de Egreso/Ingreso y se sacaron a pedido) y cada `s.section` / `amountSection` es una tarjeta casi sólida (`glassStrong`, borde `colors.border`, radio 22/26); chips normales (Editorial, 4px, sin vidrio). Excepción pedida: el botón **Guardar ingreso/egreso** sí va como en la versión de vidrio ("con el brillo"): color sólido `accentColor`, borde `colors.glassBorderSoft` (casi imperceptible), radio 16. Historia: el 2026-10-08 se habían descartado las tres variantes de vidrio (fondo + tarjetas, solo botones, fondo suave) por "brillo innecesario / bordes muy Claude" — lo que NO volvió es el vidrio en los botones. Si se pide cambiar algo de esto, preguntar antes.
- **Glassmorphism (2026-10-08, pedido del usuario) en el menú del +** (y antes también en el formulario, revertido — ver punto anterior). Tokens nuevos en `theme/colors.ts`: `glassBg`, `glassStrong`, `glassBorder`, `glassBackdrop`. Formulario: `GlassBackdrop` (manchas de color + UN solo `BlurView` de pantalla completa; no un blur por tarjeta, que en Android dentro de un scroll es caro y parpadea) y cada `s.section` es una tarjeta translúcida. Menú del +: fondo desenfocado en vez de negro, hoja y opciones de vidrio. El overlay de `(tabs)/_layout.tsx` quedó transparente (se mantiene la capa y su orden por el bug de taps). En Android, `BlurView` necesita `experimentalBlurMethod: 'dimezisBlurView'` o no desenfoca. El APK instalado (11/08) ya incluye `expo-blur` y `expo-image-picker`.
- Para Fase 3 (avisos de seguridad preexistentes del advisor de Supabase): funciones SECURITY DEFINER ejecutables por `anon` (`approve_member`, `reject_member`, `generate_invite_code`, `is_household_*`), protección de contraseñas filtradas desactivada, `gmail_connections` con RLS sin políticas.
- Plan acordado: Fase 1 base de datos (saldo inicial, método obligatorio, transferencias, pago de resumen, RPC de saldos, totales solo ARS) → Fase 2 Inicio nuevo + onboarding "¿cuánto tenés hoy?" → Fase 3 limpieza pre-release (capturas del tutorial, borrados físicos en caché local, Google login) → Fase 4 APK de release firmado en el celular del usuario (no stores todavía).

## Ahorros: BLOQUEADO, se rehace desde cero (2026-10-15)
**Por ahora no hacer NINGÚN cambio en ahorros** (pedido del usuario, 2026-10-15): prioridad dashboard web y WhatsApp. El usuario probó la separación ahorros/objetivos y la rechazó ("muy difícil de entender, no me gusta para nada"). **Pidió bloquear Ahorros y repensarlo desde cero antes de tocar código.** No reactivar ni proponer el diseño anterior.
- **Hoy:** la pestaña **Ahorros del Inicio muestra un cartel "Próximamente"** con cintas de obra en X (`src/components/ui/ComingSoon.tsx`, colores `tapeYellow`/`tapeBlack` del tema; `AccountHero.comingSoon`). Presupuestos volvió a **Presupuestos · Objetivos**. Las subcategorías con `es_ahorro = true` no se listan en ningún selector (`CategoryService` las filtra), así que no se puede aportar a un ahorro.
- **Lo que queda en la base:** `categories.es_ahorro` (distingue ahorro de objetivo), `savings_adjustments.motivo`, `balance_adjustments.motivo`, RPC `withdraw_savings` (sin uso en la app), `adjust_savings(goal, saldo, motivo)` (lo usa el "¿cuánto ya tenés?" de objetivos). El ahorro del usuario es **"Mi ahorro" = $350.000** como ajuste "Monto inicial" (el aporte original desde Efectivo está en la papelera — si se restaura se cuenta dos veces). **No suma en el Total.**
- **Idea del usuario para el rediseño** (punto de partida, falta definirla con él):
  - Ahorro = ver la plata que cada uno **apartó de su sueldo o de una cuenta de débito** (nunca de una tarjeta de crédito).
  - Tiene que ser **simple de entender**: "pongo plata de mi dinero en un ahorro". Lo que confundía: la pestaña tenía botones que llevaban a Objetivos (crear / ver), y cambiar el monto no se entendía.
  - **Varias monedas**: dólar y euro además de pesos (su ahorro real está en dólares).
  - Ahorros y objetivos no se mezclan.

## Hogar rediseñado (2026-10-15) — prototipo aprobado
Prototipo: https://claude.ai/artifact/41abrqdUWa24DTBDhyr2Tn ("me encanta, pasalo a la app"). **No re-preguntar el diseño.**
- `app/(tabs)/hogar.tsx` quedó solo con "sin hogar" (crear / unirse); con hogar monta `src/components/household/HouseholdOverview.tsx`.
- Encabezado verde (`colors.brand`, token nuevo) con foto, **tipo** arriba del nombre, avatares de los miembros y pestañas tipo carpeta **Resumen · Gastos · Miembros** (como el Inicio).
- **Resumen** = el mes de TODOS los miembros: total gastado, "Quién puso cuánto" (barra partida), **balance mitad y mitad** calculado con los gastos del mes (`utils/householdBalance.ts`, con tests), "En qué se fue" (top 5 categorías), presupuesto más cargado + objetivo del hogar, últimos 3 gastos.
- **Gastos**: por mes (flechas), filtro por quién pagó, "c/u" = monto / cantidad de miembros, botón "Agregar gasto compartido".
- **Miembros**: tarjeta por persona (rol, cuánto puso, cuántos gastos cargó), "Quitar" (admin), solicitudes, código de invitación (Compartir / Nuevo código), "Salir del …" (no admin).
- **Tipo de hogar**: `households.tipo` (migración `20261015000002`): hogar · departamento · casa · pareja · familia · amigos. Lo edita el admin (lápiz → nombre, foto, tipo, descripción; `HouseholdService.update` valida con `UpdateHouseholdSchema`). Solo cambia los textos de la pantalla ("Gastado en el departamento", "Salir de la casa").
- **Deudas**: la tabla `debts` nunca se llenaba (el formulario no manda `miembros_split`): se sacaron `getDebts`/`markDebtPaid` y la sección.
- **"Saldar"** (2026-10-15, decidido con el usuario): es un **movimiento de plata real** — el que paga elige de qué cuenta sale, el que cobra elige en qué cuenta entra; **cualquiera de los dos** lo carga y el otro completa su cuenta después ("X marcó que te pagó $Y · ¿En qué cuenta entró?", tarjeta arriba de Hogar); **monto editable** (se puede pagar una parte, nunca más de lo que falta). Tabla `household_settlements` (migración `20261015000003`) + RPCs `settle_household` / `complete_settlement` / `undo_settlement` (SECURITY DEFINER con validación: 3 avisos del advisor, intencionales). Cada lado es un `balance_adjustments` con motivo ("Te pagó Ana" / "Le pagaste a Ana"): mueve el saldo de la cuenta pero no es ingreso ni gasto, y sale en el historial de la cuenta. El balance del mes descuenta lo saldado (`householdBalance`, `settled`). En Gastos aparecen como "PAGOS ENTRE USTEDES"; tocar uno lo deshace (devuelve la plata a las dos cuentas). Con 3+ miembros solo se informa, sin botón.
- **Bloque de PENDIENTES** (2026-10-15, prototipo aprobado: https://claude.ai/artifact/QvGKL1SsPzXuWQka31yjdW, variante A "mazo", centrado). `src/services/pending.service.ts` arma la lista: tarjetas que vencen en ≤2 días (pagar = transferencia "Pago del resumen"), recurrentes pendientes (confirmar, con monto editable si es variable y "Deshacer"), pagos de "Saldar" donde falta tu cuenta, y solicitudes para unirse (admin). **Presupuestos NO** (no piden acción: siguen en la campanita). `PendingDeck` = bloque centrado, uno por vez, botones **"Más tarde"** (no "Omitir": en Recurrentes omitir = "este mes no se paga") y la acción; la X deja todo para más tarde. **Salta al entrar al Inicio solo si hay un pendiente NUEVO que ya llegó** (claves ya mostradas en AsyncStorage `fiaka_pending_shown`); las recurrentes que todavía no vencen van a la lista pero no lo hacen saltar. `PendingSection` (reemplaza a `PendingRecurrentsSection`, borrado) muestra todo en el Inicio con "Resolver ahora". La tarjeta de saldo pendiente se sacó de Hogar (vive acá).

## Spec: dashboard web + suscripción (definido con el usuario, 2026-10-15)
Maqueta aprobada: https://claude.ai/artifact/DHAm6Qw8fNFxzKCwaetmQa ("me encantó"). **No re-preguntar estas decisiones.**
- **Modelo: Gratis + Premium.** Gratis para siempre: la app básica (cargar gastos, cuentas, presupuestos). Premium: dashboard web, Hogar compartido, búsqueda IA, reportes.
- **Planes: individual Y hogar** (el de hogar paga uno y cubre a todos los miembros). **Mensual y anual** (anual con descuento). Precio: lo define el usuario antes de la etapa 3.
- **Cobro: Mercado Pago Suscripciones** (preapproval, ARS). Stripe no opera para cobrar desde Argentina.
- **Validación: SOLO en Supabase.** Webhook de Mercado Pago → Edge Function (verifica firma) → tabla `subscriptions` (estado, plan, hasta cuándo). App y web solo LEEN el estado; nada se activa del lado del cliente.
- **Desde la app:** Perfil → "Tu plan" → "Suscribirme" abre la web de Fiaka (misma cuenta) → paga → "Volver a Fiaka" (deep link) → la app relee el estado.
- **Google Play (para cuando se publique):** hoy se distribuye por APK, sin restricción. En la tienda, según lo investigado (2026-10-15), el cobro por fuera de Google Play recién se habilitó en EE.UU./Reino Unido/EEE y otras regiones llegarían hasta 2027 → para Argentina habría que (a) sacar el botón de pago de la versión de la tienda (se compra en la web, la app reconoce la cuenta) o (b) sumar Google Play Billing. Revisar la política oficial al publicar.
- **Etapas:** 0 cuentas (usuario: Vercel, Mercado Pago developers, dominio) → **1 base del dashboard** (`apps/web`, Next.js, login, Resumen, Movimientos; dirección de prueba de Vercel) → 2 resto de secciones → 3 suscripción en modo prueba → 4 app (Tu plan + bloqueo de Premium + volver a la app) → 5 producción (dominio + SMTP + Mercado Pago real).
- **Sin `vercel.app` a la vista** (pedido del usuario, 2026-10-15): el dashboard se publica SOLO con el dominio propio de Fiaka. No compartir ni usar como dirección pública la URL de prueba de Vercel.
- **Etapa 1 hecha (2026-10-15):** `apps/web` con login (mail/contraseña + Google), Resumen y Movimientos con datos reales (verificado en el navegador con la sesión del usuario), selector Personal/Hogar (cookie `fiaka_ctx`), tema Sistema/Claro/Oscuro. Las demás secciones figuran "Pronto". Correr: `npm run dev --workspace=@fiaka/web` (puerto 3000; `.claude/launch.json` → "web"), con `apps/web/.env.local` (copia de la URL y la anon key de la app, NO va a git). `@supabase/ssr` 0.6 no encaja con los genéricos de supabase-js 2.10x: los clientes se castean a `SupabaseClient<Database>` (ver `lib/supabase/*`). El build no corre ESLint (el del monorepo no es compatible con `next lint`); los tipos se validan con `npm run type-check`. Para el ingreso con Google en la web hay que agregar las Redirect URLs en Supabase (localhost:3000 y el dominio final).
- `apps/web` usa **las mismas versiones** que `apps/admin` (Next 15.5, React 19.2, @supabase/ssr 0.6): ya están en el `node_modules` de la raíz, no se baja nada y no cambia el árbol que usa la app móvil. `apps/admin` es el panel de administración (usa la service key): **nunca** mezclarlo con el dashboard de usuarios.

## Spec: informe semanal (definido con el usuario, 2026-12-06)

Decisiones cerradas vía cuestionario. **No re-preguntar esto.** Resúmenes mensuales/anuales quedan para idear más adelante, a pedido del usuario.

- **Feature para todos los usuarios**, no un informe personal fuera de la app. Semana **cerrada de lunes a domingo**; **personal y hogar en secciones separadas** (hogar = total del hogar, no "mi parte").
- **Secciones:** resumen (ingresos/egresos/balance), gasto por categoría (dona), mayores gastos (top 5), gasto por día, comparación con la semana anterior, presupuestos, cuotas y recurrentes de la semana que empieza, gasto por medio de pago.
- **Monedas separadas, sin convertir.** Las frases de análisis son **reglas fijas** (`weeklyInsights`), aisladas para poder pasarlas a Haiku más adelante.
- **Reglas de cálculo:** cuotas en su fecha de vencimiento; afuera transferencias, recurrentes pendientes y papelera. Presupuestos del **mes del domingo de cierre** (R5). El informe se calcula **en vivo**, no se guarda (R6): corregir un movimiento viejo actualiza su semana. Contra una semana anterior en cero se muestra el monto, nunca un porcentaje (R7).
- **Entrega:** aviso los lunes 8:00 (hora del celular) **solo si la semana tuvo movimientos**; tocarlo abre el informe (R3). Tarjeta "Tu semana está lista" en Inicio hasta abrirla. "Semanas anteriores" se abre desde el propio informe (R4). Se apaga desde Perfil → Notificaciones (`resumen_semanal`).
- **Email: etapa 2**, bloqueado hasta tener dominio propio (sin dominio verificado los mails van a spam). Va a necesitar el informe del lado del servidor.

**Implementación:** el cálculo es una función pura con tests (`buildWeeklyReport` en `packages/shared/src/utils/weeklyReport.ts`); `weeklyReport.service.ts` trae los datos y programa el aviso **local** (como el resto de los avisos: no hay servidor de push). Pantallas en `app/weekly-report/`. Se eliminó el viejo aviso fijo "Resumen semanal" de las 9:00, que llegaba aunque no hubiera datos; `syncNotification` lo cancela en los celulares que ya lo tenían.

## Nueva entrada + Premium (definido con el usuario, 2026-12-06)
Prototipo aprobado: https://claude.ai/artifact/FbSwrmPsFvQpEj9K56FQNa. **No re-preguntar estas decisiones** (complementan la spec de dashboard web + suscripción):
- **Prueba gratis:** 14 días de Premium al registrarse, **sin tarjeta**, manejada en nuestra base (no en Mercado Pago).
- **Hogar:** crearlo requiere Premium o prueba; **unirse** a un hogar cubierto por plan Hogar es gratis.
- **Usuarios que ya existen:** Premium "fundador" gratis (una marca en la base).
- **Nunca se cobra en el onboarding**; solo se ofrece la prueba.
- **Cobro fallido:** 7 días de gracia. Vencido o cancelado: no se borra nada, lo Premium queda en solo lectura.
- **Precios y descuento anual:** los define el usuario; hasta entonces `[PRECIO]` / `[DESCUENTO]`.

**Etapa A hecha (rama `feat/nueva-entrada`) — la entrada, sin nada de Premium todavía:**
- Sin sesión se arranca en **`(auth)/welcome`** (qué es Fiaka + "Crear cuenta" / "Ya tengo cuenta"), no en el login. `useAuth` y `app/index.tsx` redirigen ahí.
- Registro: **"Continuar con Google"** arriba del primer paso.
- Onboarding de **4 pasos**: nombre → **¿cuánto tenés hoy?** (dejarlo vacío muestra un aviso antes de seguir) → **tarjeta de crédito** (`step-tarjeta.tsx`, alta corta: banco, marca, nombre, cierre, vencimiento) → hogar ("Ahora no" termina). Sin botón "Saltar" global.
- Se borraron el recorrido de pantallas (`step-tutorial`, `TutorialVisuals`), `step-categorias` (las categorías vienen todas; los presupuestos se ponen desde Inicio) y `step4` (avisos).
- **El permiso de avisos se pide al cargar el primer movimiento** (`NotificationService.askOnFirstUse`, solo si nunca se pidió).
- **"Primeros pasos"** en Inicio (`components/home/FirstSteps.tsx` + `firstSteps.service.ts`): saldo, primer gasto, presupuesto, hogar; se tachan con los datos reales y la tarjeta desaparece para siempre al completarse o con "Ocultar" (AsyncStorage `fiaka_first_steps_hidden_<uid>`).
- **Entrada v3 (2026-12-10, rama `feat/entrada-v3`, prototipo aprobado en el mismo artifact, página "Versión 3"):** bienvenida, login, registro y los 4 pasos con **fondo verde inmersivo + hoja crema** (`src/components/entry/EntryUI.tsx`: `EntryScreen`, `EntryButton`, `EntryField`, `StepBar`, `rise()`, `PressScale`; colores `entry*`/`onBrand*`/`shadow*` del tema). Registro en una sola pantalla (nombre, mail, contraseña con "Ver"; ya no pide apellido ni repetir la contraseña). Hogar: lista de 3 opciones, "Crear" pide nombre (arranca en "Casa de {nombre}"). Primeros pasos: barra de 4, el próximo paso con botón. Inicio: "Buenos días" y "Últimos movimientos" sin mayúsculas espaciadas. Reglas de diseño: sin eyebrows ni letras espaciadas, montos `tabular-nums`, apretado 0.97 y respeta "reducir movimiento".
- **Falta (etapas B–D):** el aviso de la prueba en Inicio, la marca PREMIUM en "Crear un hogar" y "14 días gratis" en la bienvenida se suman cuando exista la tabla `subscriptions` (mostrarlos antes sería prometer algo que la app no hace).

## QA completo en dispositivo (2026-10-10) — decisiones y reglas que salieron
- **Nunca esperar llamadas a Supabase dentro de `onAuthStateChange`** (2026-10-14): supabase-js corre ese callback con el lock de auth tomado (p. ej. en `exchangeCodeForSession` del login con Google) y cualquier query necesita el mismo lock → deadlock, la app queda en el loader para siempre. Lo que haya que cargar va en `setTimeout(..., 0)` (ver `useAuth.ts`). El código de OAuth se intercambia una sola vez con `exchangeOAuthCode` (`auth.service.ts`), compartido entre el navegador y `app/auth/callback.tsx`; esa pantalla muestra un mensaje si a los 15 s no entró.
- **Toasts dentro de los Modal**: en Android cada `<Modal>` es una ventana aparte y el `<Toast />` de la raíz queda DETRÁS (las validaciones "no hacían nada"). Todo `<Modal>` lleva su propio `<Toast />` antes de `</Modal>`. **Cualquier Modal nuevo tiene que llevarlo.**
- **"Atrás" en menús propios** (2026-10-15): los paneles armados a mano (no `<Modal>`) no se cierran solos con el atrás/gesto de Android. Cada uno necesita su `BackHandler` mientras está abierto (como `Sidebar` y el menú del + en `CustomTabBar`).
- **Teclado**: con edge-to-edge `adjustResize` no funciona. Raíz de la app, overlays de modales y modales `pageSheet` usan `KeyboardPaddingView`. Modal nuevo con inputs → envolverlo.
- **Recurrentes llevan medio de pago** (obligatorio en el form). Si es TU tarjeta de crédito, al confirmar se fecha al vencimiento del resumen (`cardDueDateFor` en `recurring.service`). Si la confirma otro miembro del hogar, la base usa su Efectivo.
- **Cambiar contraseña se sacó de Perfil** (pedido del usuario: "es inútil"; además llamaba a un método inexistente). Recuperar contraseña sigue por `(auth)/forgot-password` → `(auth)/reset-password`.
- **"Escanear ticket" se sacó del menú +**: el OCR nunca se implementó.
- **Notificaciones / avisos** (rehecho 2026-10-15): una sola fuente, `src/services/alerts.service.ts` (`getFeed`), para la campanita (`app/notifications.tsx`, nuevos arriba / anteriores abajo; al abrirla quedan vistos), el **número rojo** de la campanita en Inicio (`getUnreadCount`) y los **avisos que llegan solos** (`sync`, todos LOCALES: no hay servidor de push). Presupuesto 80/100% → al momento, una vez por mes (la primera vez solo anota los ya cruzados, sin ráfaga). Recurrente pendiente → el día que toca, 10 h. Tarjeta → 2 días antes y el día del vencimiento, 10 h. Resumen semanal → si está activado. Todo se reprograma al abrir/volver a la app, al cambiar Perfil → Notificaciones y al guardar un movimiento (`useLocalNotifications` en `(tabs)/_layout`, que también abre `data.route` al tocar un aviso). Respetan `notificaciones_config`. "Nuevo gasto compartido" figura como **Próximamente**: necesita push desde el servidor (Firebase + `eas.projectId`, hoy `REEMPLAZAR_CON_PROJECT_ID`; 0 filas en `push_tokens`) — se hará junto con WhatsApp.
- **Recordatorios diarios**: 14 y 21 h (el usuario los quiere ahí), 24 mensajes con tonos variados pero siempre "entrá y anotá tus gastos".
- **Inicio**: "gasto mayor" sale del desglose del mes y excluye Ahorro/objetivos; la proyección dice "en el mes vas a gastar"; en modo Hogar la pestaña "Este mes" muestra categorías y "Por persona" quién gastó; "Últimos movimientos" muestra una compra en cuotas con su fecha de carga + "cuota 1/N".
- **Alta de cuenta** pide "¿Cuánto tenés hoy?" (opcional → `saldo_inicial`).
- **Hogar → "+ Agregar" / "Gasto"** abren el form con `?compartida=true` (arranca como gasto del hogar).
- Pruebas por ADB: escribir "rr" con `adb input text` dispara el atajo de recarga del modo desarrollo (no es un bug); un texto que empieza con "-" se toma como opción del comando.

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

## Assets de imagen

Listos desde el commit `5d443f2` (íconos reales de la marca): `icon.png`, `splash-icon.png`, `adaptive-icon.png`, `favicon.png` y `notification-icon.png` en `apps/mobile/assets/`.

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
9. `20260730000001_seed_default_payment_methods.sql` — trigger `on_user_created_seed_payment_methods`: siembra "Efectivo" y "Débito" al crear un usuario nuevo (`payment_methods.user_id` es NOT NULL, así que —a diferencia de categorías— no se puede sembrar como filas globales `es_sistema`)
10. `20260730000002_credit_cards_and_installments.sql` — campos de tarjeta de crédito en `payment_methods` (banco, marca, cierre, vencimiento, límite, alerta%, color), tabla `installment_plans` + RLS, y `installment_plan_id`/`cuota_numero` en `transactions`
12. `20261006000001_household_photo_description.sql` — `households.descripcion` + `foto_path`, bucket **privado** `household-photos` (carpeta por hogar; leen miembros, sube el admin; se muestra con URL firmada), RPC `regenerate_household_invite`. **Bug arreglado**: crear hogar fallaba siempre en el celular porque el cliente generaba el link con `crypto.randomUUID()` (no existe en Hermes); ahora el link lo genera la base (default) y la regeneración va por la RPC. **Ojo**: no existía NINGÚN bucket de Storage — el avatar de perfil (`user.service.uploadAvatar`, bucket `avatars`) no puede funcionar hasta crear ese bucket; además usa la API vieja de expo-file-system (hay que importar `expo-file-system/legacy`, como hace `HouseholdService.uploadPhoto`).
13. `20261009000001_account_ledger.sql` — vista de cuenta (`app/accounts/[id].tsx`, se abre tocando una cuenta en Efectivo/Bancos del Inicio): RPC `get_account_ledger(cuenta, desde, hasta)` → `{opening, rows}` con movimientos, transferencias ("Ya pagué") y ajustes; el saldo fila por fila se calcula en `AccountsService.getLedger`. **"Ajustar saldo" ahora deja rastro** (pedido del usuario, 2026-10-09): tabla `balance_adjustments` + RPC `adjust_account_balance` (calcula la diferencia en el servidor). Ya NO se mueve `saldo_inicial` — eso reescribía el saldo de todos los meses pasados. Un ajuste no es ingreso ni egreso: solo cuenta para el saldo. `get_account_balances` suma los ajustes.
14. `20261014000001_security_hardening.sql` — Fase 3, avisos del security advisor. Los helpers de RLS (`is_household_member`, `is_household_admin`, `shares_household_with`) se mudaron al schema **`private`** (la API REST no lo expone; las políticas siguen andando porque guardan la función por OID). **En migraciones nuevas escribilos con schema: `private.is_household_member(...)`**; sin el prefijo la migración falla. A propósito anon CONSERVA el EXECUTE sobre esos helpers: 26 políticas de public son `to public` y sin él las consultas sin sesión darían "permission denied" en vez de vacío. `approve_member`, `reject_member`, `generate_invite_code` y `regenerate_household_invite` ya no los puede llamar anon (revocado de PUBLIC y de anon). `pg_trgm` pasó al schema `extensions`. Quedan 4 avisos "authenticated SECURITY DEFINER" que son intencionales (approve/reject validan admin; generate_invite_code necesita ver todos los códigos; get_gmail_connection_status solo devuelve tu estado sin tokens). Pendiente del usuario: activar protección de contraseñas filtradas en el panel.
15. `20261014000002_savings_adjustments.sql` — tabla `savings_adjustments` (ajustes de lo ahorrado con historial; no son gasto ni ingreso) + RLS; `get_goal_saved` los suma.
16. `20261015000001_savings_vs_goals.sql` — `categories.es_ahorro`, `motivo` en los dos tipos de ajuste, `adjust_savings` con motivo, RPC `withdraw_savings`, `get_account_ledger` muestra el motivo, y mudanza de lo cargado en "Ahorro" a secas a un ahorro "Mi ahorro" por usuario. (La UI de ahorros quedó bloqueada, ver sección "Ahorros: BLOQUEADO".)
17. `20261015000002_household_kind.sql` — `households.tipo` (hogar, departamento, casa, pareja, familia, amigos).
18. `20261015000003_household_settlements.sql` — "Saldar" en Hogar: tabla `household_settlements` y RPCs `settle_household`, `complete_settlement`, `undo_settlement` (ver sección Hogar).
19. `20261015000004_delete_account.sql` — **borrado real de cuenta** (Google Play + Ley 25.326; antes solo marcaba `users.deleted_at`). `delete_account_data(uid)` (solo `service_role`) borra lo que la cascada no puede (splits, deudas, transferencias, ajustes, movimientos incluida la papelera) y resuelve los hogares que administra: pasan al miembro aceptado más antiguo o, si queda solo, se borran (devuelve las fotos a borrar). Lo llama la **Edge Function `delete-account`** (`supabase/functions/delete-account`, desplegada con verify_jwt): verifica la sesión, llama la función, borra avatar y fotos por la API de Storage (la base no deja borrarlos por SQL) y `auth.admin.deleteUser`, que arrastra el resto. App: Perfil → Eliminar cuenta (`UserService.deleteAccount`, también cancela los avisos locales); el botón muerto de Ajustes se sacó. Web: `/eliminar-cuenta`, **pública** (Play pide una URL para pedir la baja), con confirmación escribiendo ELIMINAR; el login acepta `?next=` (validado con `safeNext`). **Si se agrega una tabla con FK a `users` sin cascada, sumarla a `delete_account_data`.** Probada con usuarios simulados y rollback.
11. `20261002000001_account_balances.sql` — saldo inicial y archivado en métodos de pago, método obligatorio en movimientos, tabla `transfers`, RPC `get_account_balances` (ver spec de pestañas de cuentas). Entre la 10 y esta hay otras migraciones (presupuestos personales, objetivos, recurrentes) que no estaban listadas acá.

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
- No borrar físicamente transacciones, siempre soft delete (campo `deleted_at`). Única excepción: eliminar la cuenta (`delete_account_data`)
- No servir URLs de adjuntos directamente, siempre URLs firmadas de Supabase Storage
- No commitear archivos `.env`
- No usar console.log en código de producción

## Próximos pasos para siguiente sesión

### Plan acordado con el usuario (2026-10-14)
1. ~~Seguridad de Supabase~~ — hecho (migración `20261014000001`).
2. **Usuario:** activar protección de contraseñas filtradas en el panel de Supabase.
3. ~~QA en dispositivo~~ — hecho.
4. ~~Limpieza: TypeScript y repo~~ — hecho.
5. **APK de release firmado**: keystore propio (la contraseña la elige y guarda el usuario, fuera del repo), firma configurada sin secretos en el código, versión, instalar en el celular. Junto con esto, evaluar **login nativo de Google** (`signInWithIdToken`; necesita la huella SHA-1 de esa llave en Google Cloud).
6. Usar la app firmada unos días antes de sumar funciones.
7. Después (decidir en una reunión de la Torre Fiaka): dashboard web (prototipo aprobado), sugerencias desde Gmail (faltan políticas RLS en `gmail_connections`), Mercado Pago, publicación en Play Store (necesita dominio propio + SMTP para los mails de auth; hoy salen desde Supabase con plantilla de Fiaka en `supabase/templates/magic_link.html`).

### Pendientes de otras sesiones (revisar si siguen vigentes)
- Agregar tests E2E para flujos críticos (crear transacción, crear presupuesto).
- El menú del "+" usa `dimezisBlurView`, que no desenfoca en Android (igual que la tab bar, que se pasó a sólida).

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

### APK de release firmado (2026-10-14)
```bash
cd apps/mobile
npm run android:release   # → android/app/build/outputs/apk/release/app-release.apk
```
- **Firma:** `plugins/withReleaseSigning.js` (config plugin registrado en `app.json`) agrega `signingConfigs.release` a `android/app/build.gradle` en cada prebuild. Lee la llave de `~/.gradle/gradle.properties` (`FIAKA_UPLOAD_STORE_FILE`, `FIAKA_UPLOAD_KEY_ALIAS`, `FIAKA_UPLOAD_STORE_PASSWORD`, `FIAKA_UPLOAD_KEY_PASSWORD`). La llave está en `C:\Users\valde\fiaka-keys\fiaka-release.keystore` (alias `fiaka`, SHA-256 `99:AA:3E:BA:…:6D:03:22`), con copia de respaldo del usuario. **Nunca** poner la contraseña en el repo ni pedírsela al usuario. Si falta la config, el release falla con un mensaje claro (no firma con debug en silencio).
- **El script pasa `EXPO_NO_METRO_WORKSPACE_ROOT=1`:** sin eso, el empaquetado del release toma la raíz del monorepo y no encuentra `expo-router` (vive en `apps/mobile/node_modules`).
- **Solo `arm64-v8a` y `--max-workers=2`:** la PC tiene ~10 GB de RAM; compilar las 4 arquitecturas o todo en paralelo agota la memoria y Windows falla al abrir archivos al azar (`cannot open file ... unspecified system_category error`, configs de Babel leídas vacías). **Cerrar Metro y Chrome antes de compilar.** Si un build falló así, borrar `node_modules/<lib>/android/.cxx/RelWithDebInfo` de reanimated, worklets, expo-modules-core y screens (pueden quedar PCH corruptos). Tarda ~14 min.
- **Instalar:** release y debug comparten `com.fiaka.app` con firmas distintas → hay que desinstalar una para instalar la otra (se pierde la sesión y los ajustes locales; los datos están en Supabase). Verificar la firma con `java -jar <build-tools>/lib/apksigner.jar verify --print-certs app-release.apk`.

### Para instalar por primera vez:
```bash
cd apps/mobile
npm install
npx expo install @expo-google-fonts/nunito
npx expo run:android   # solo si necesitás rebuild nativo
```
