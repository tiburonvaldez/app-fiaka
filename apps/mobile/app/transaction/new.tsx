import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Platform,
  Modal,
  FlatList,
} from 'react-native';
import Animated, { runOnJS, useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Spinner } from '@/src/components/ui/Spinner';
import { ScreenLoader } from '@/src/components/ui/ScreenLoader';
import { SaveConfirmation, type SaveConfirmationData } from '@/src/components/transaction/SaveConfirmation';

import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreateTransactionSchema, CreateRecurringTemplateSchema, buildInstallmentPlan, installmentDates, interestSurchargePct, formatCurrency, resolveCategoryIcon } from '@fiaka/shared';

import { DailyReminderService } from '@/src/services/dailyReminder.service';
import { AlertsService } from '@/src/services/alerts.service';
import { NotificationService } from '@/src/services/notification.service';
import { TransactionsService } from '@/src/services/transactions.service';
import { RecurringService } from '@/src/services/recurring.service';
import { CategoryService } from '@/src/services/category.service';
import { PaymentMethodService } from '@/src/services/payment-method.service';
import { InstallmentsService } from '@/src/services/installments.service';
import { HouseholdService } from '@/src/services/household.service';
import { GoalService } from '@/src/services/goal.service';
import { useAuthStore } from '@/src/stores/auth.store';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily, Spacing } from '@/src/theme';
import { notifyError } from '@/src/utils/notify';
import type { Category, PaymentMethod } from '@fiaka/shared';
import { haptic } from '@/src/utils/haptics';
import { AppSwitch } from '@/src/components/ui/AppSwitch';
import { Toast } from '@/src/components/ui/Toast';
import { handlePlanLimitError } from '@/src/utils/planLimit';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const FULL_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "este mes" si la fecha cae en el mes actual; si no, "en noviembre". */
function monthPhrase(fecha: string): string {
  const [y, m] = fecha.slice(0, 10).split('-').map(Number);
  const now = new Date();
  if (y === now.getFullYear() && m === now.getMonth() + 1) return 'este mes';
  return `en ${FULL_MONTHS[(m ?? 1) - 1] ?? ''}`;
}

/** Último método de pago usado, para preseleccionarlo en el próximo movimiento. */
const LAST_PAYMENT_METHOD_KEY = 'fiaka_last_payment_method';
const ITEM_HEIGHT = 44;

const CURRENCY_SYMBOL: Record<string, string> = {
  ARS: '$', USD: 'US$', BRL: 'R$', CLP: '$', COP: '$', UYU: '$U', PEN: 'S/', GBP: '£',
};

// Auto-inserts "." as a thousands separator while the user types; "," (decimals) stays manual.
function formatAmountInput(raw: string): string {
  const commaIndex = raw.indexOf(',');
  const rawInt = commaIndex === -1 ? raw : raw.slice(0, commaIndex);
  const intDigits = rawInt.replace(/\D/g, '');
  const intFormatted = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (commaIndex === -1) return intFormatted;
  const decDigits = raw.slice(commaIndex + 1).replace(/\D/g, '').slice(0, 2);
  return `${intFormatted},${decDigits}`;
}

// Formats a raw DB number (1300.5) into the input's display format ("1.300,50").
function numberToInputString(n: number): string {
  const [intPart, decPart] = n.toFixed(2).split('.');
  const intFormatted = (intPart ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decPart === '00' ? intFormatted : `${intFormatted},${decPart}`;
}

export default function NewTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tipo?: string; id?: string; metodo?: string; ahorro?: string; objetivo?: string; compartida?: string }>();
  // Modo ahorro ("Aportar" en la pestaña Ahorros): siempre egreso y la
  // categoría queda fijada en Ahorro; solo se elige a qué objetivo va.
  const ahorroMode = params.ahorro === '1';
  const [ahorroId, setAhorroId] = useState<string | null>(null);
  const editId = params.id;
  const { user } = useAuthStore();
  const { currentHousehold } = useHouseholdStore();

  const today = new Date();
  const [tipo, setTipo] = useState<'ingreso' | 'egreso'>(params.tipo === 'ingreso' ? 'ingreso' : 'egreso');
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [day, setDay] = useState(today.getDate());
  const [month, setMonth] = useState(today.getMonth());
  const [year, setYear] = useState(today.getFullYear());
  const [showDatePicker, setShowDatePicker] = useState(false);
  // "+ Agregar" desde la pantalla Hogar llega con ?compartida=true: arranca como gasto del hogar.
  const [esCompartida, setEsCompartida] = useState(params.compartida === 'true');
  // El hogar no tiene ingresos (decisión del usuario, 2026-10-09): la opción
  // Personal/Hogar solo existe para gastos, y un ingreso nunca se guarda compartido.
  const compartida = tipo === 'egreso' && esCompartida && !!currentHousehold;
  useEffect(() => {
    if (tipo === 'ingreso') setEsCompartida(false);
  }, [tipo]);
  const [esRecurrente, setEsRecurrente] = useState(false);
  const [frecuencia, setFrecuencia] = useState<'mensual' | 'anual'>('mensual');
  const [montoVariable, setMontoVariable] = useState(false);
  const [mesDelAnio, setMesDelAnio] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<string | null>(null);
  // Para leerlo al volver a la pantalla sin que elegir una categoría re-dispare la recarga.
  const selectedParentRef = useRef<string | null>(null);
  selectedParentRef.current = selectedParentId;
  const [subcategories, setSubcategories] = useState<Category[]>([]);
  const [subcatId, setSubcatId] = useState<string | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [householdMemberCount, setHouseholdMemberCount] = useState<number | null>(null);

  // ── Cuotas (solo para egresos con tarjeta de crédito) ─────────────────────
  const [cuotas, setCuotas] = useState(1);
  const [cuotasOtra, setCuotasOtra] = useState('');
  const [sinInteres, setSinInteres] = useState(true);
  // Monto de cada cuota — lo que dice el ticket/posnet. Con eso alcanza para
  // calcular el total (monto × cantidad); no hace falta pedir la tasa (TNA/CFT),
  // que nadie tiene a mano al momento de comprar.
  const [montoCuota, setMontoCuota] = useState('');

  const amountRef = useRef<TextInput>(null);
  const subRowOpacity = useSharedValue(0);
  const contentOpacity = useSharedValue(1);
  const contentTranslateX = useSharedValue(0);
  const prevTipoRef = useRef(tipo);
  const skipTipoResetRef = useRef(!!editId);
  const [isLoadingEdit, setIsLoadingEdit] = useState(!!editId);

  // La tarjeta seleccionada, si es de crédito: habilita el bloque de cuotas.
  const tarjetaCredito = paymentMethods.find((m) => m.id === paymentMethodId && m.tipo === 'credito') ?? null;
  const permiteCuotas = tipo === 'egreso' && !!tarjetaCredito && !editId;
  const enCuotas = permiteCuotas && cuotas > 1;

  // Aviso para "1 pago" con tarjeta: también se corre al mes del vencimiento,
  // no al de la compra, y sin esto no queda claro por qué.
  const unPagoPreview = (() => {
    if (!permiteCuotas || enCuotas || !tarjetaCredito) return '';
    const fechaStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    try {
      const [fy, fm] = installmentDates(fechaStr, tarjetaCredito.dia_cierre, tarjetaCredito.dia_vencimiento, 1)[0]!.split('-').map(Number);
      const mesLabel = `${MONTHS[(fm ?? 1) - 1]} ${fy}`;
      return `Se cuenta como gasto de ${mesLabel} — cuando vence ese resumen`;
    } catch {
      return '';
    }
  })();

  // Vista previa en vivo: cuánto se paga por mes y desde cuándo. Es lo que hace
  // entendible que el mes muestre la cuota y no el total de la compra.
  const cuotaPreview = (() => {
    if (!enCuotas || !tarjetaCredito) return '';
    const base = parseFloat(monto.replace(/\./g, '').replace(',', '.'));
    if (isNaN(base) || base <= 0) return 'Ingresá el monto para ver el valor de cada cuota';

    const cuotaNum = montoCuota.trim() ? parseFloat(montoCuota.replace(/\./g, '').replace(',', '.')) : null;
    if (!sinInteres && (cuotaNum == null || !Number.isFinite(cuotaNum) || cuotaNum <= 0)) {
      return 'Ingresá el monto de cada cuota para ver el total';
    }
    const montoFinal = sinInteres ? null : cuotaNum! * cuotas;

    const fechaStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    try {
      const plan = buildInstallmentPlan({
        montoTotal: base,
        cantidad: cuotas,
        sinInteres,
        montoFinal,
        fechaCompra: fechaStr,
        diaCierre: tarjetaCredito.dia_cierre,
        diaVencimiento: tarjetaCredito.dia_vencimiento,
      });
      const primera = plan[0]!;
      const [py, pm] = primera.fecha.split('-').map(Number);
      const mesLabel = `${MONTHS[(pm ?? 1) - 1]} ${py}`;
      const moneda = user?.moneda_preferida ?? 'ARS';
      const recargo = interestSurchargePct(base, sinInteres, montoFinal);

      const linea1 = `${cuotas} cuotas de ${formatCurrency(primera.monto, moneda)} · desde ${mesLabel}`;
      if (recargo == null) return linea1;

      const total = plan.reduce((acc, c) => acc + c.monto, 0);
      return `${linea1}\nTotal ${formatCurrency(total, moneda)} · +${recargo.toFixed(0)}% sobre el precio de lista`;
    } catch {
      return '';
    }
  })();

  const isIngreso = tipo === 'ingreso';
  const accentColor = isIngreso ? colors.income : colors.expense;
  const currencySymbol = CURRENCY_SYMBOL[user?.moneda_preferida ?? 'ARS'] ?? '$';
  const formattedDate = `${String(day).padStart(2, '0')} ${MONTHS[month]} ${year}`;
  const householdName = currentHousehold?.nombre ?? 'Hogar';

  useEffect(() => {
    loadCategories();
    if (!editId) setTimeout(() => amountRef.current?.focus(), 200);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (user) PaymentMethodService.getForUser(user.id).then(setPaymentMethods).catch(() => {});
      // Al volver de "+ Nueva" (pantalla Categorías) la categoría recién creada
      // tiene que aparecer sin salir y volver a entrar al formulario.
      loadCategories();
      // Lo mismo con las subcategorías de la categoría que ya estaba elegida.
      const parentId = selectedParentRef.current;
      if (parentId) {
        CategoryService.getSubcategories(parentId)
          .then((subs) => {
            setSubcategories(subs);
            if (subs.length > 0) subRowOpacity.value = withTiming(1, { duration: 200 });
          })
          .catch(() => {});
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, tipo])
  );

  // Método preseleccionado (es obligatorio): el que viene por parámetro (los
  // accesos rápidos de cada pestaña de Inicio), si no el último usado, si no
  // Efectivo. En edición manda el del movimiento.
  useEffect(() => {
    if (editId || paymentMethods.length === 0) return;
    if (paymentMethodId && paymentMethods.some((m) => m.id === paymentMethodId)) return;
    (async () => {
      const last = await AsyncStorage.getItem(LAST_PAYMENT_METHOD_KEY).catch(() => null);
      const pick =
        paymentMethods.find((m) => m.id === params.metodo) ??
        paymentMethods.find((m) => m.id === last) ??
        paymentMethods.find((m) => m.tipo === 'efectivo') ??
        paymentMethods[0];
      if (pick) setPaymentMethodId(pick.id);
    })();
  }, [paymentMethods, editId]);

  // ── Edit mode: load the existing transaction and prefill the form ──────────
  useEffect(() => {
    if (!editId) return;
    (async () => {
      try {
        const data = await TransactionsService.getById(editId);
        if (!data) return;

        skipTipoResetRef.current = true;
        setTipo(data.tipo === 'ingreso' ? 'ingreso' : 'egreso');
        setMonto(numberToInputString(data.monto));
        setDescripcion(data.descripcion ?? '');

        const [y, m, d] = data.fecha.slice(0, 10).split('-').map(Number);
        if (y && m && d) { setYear(y); setMonth(m - 1); setDay(d); }

        setEsCompartida(!!data.es_compartida);
        setPaymentMethodId(data.payment_method_id ?? null);
        setCategoriaId(data.categoria_id ?? null);
        setSelectedParentId(data.categoria_id ?? null);
      } catch {
        notifyError('No se pudo cargar la transacción');
      } finally {
        setIsLoadingEdit(false);
      }
    })();
  }, [editId]);

  useEffect(() => {
    loadCategories();
    if (skipTipoResetRef.current) {
      skipTipoResetRef.current = false;
    } else {
      setCategoriaId(null);
      setSelectedParentId(null);
      setSubcategories([]);
      setSubcatId(null);
      subRowOpacity.value = 0;
    }

    if (prevTipoRef.current !== tipo) {
      const direction = tipo === 'ingreso' ? 1 : -1;
      prevTipoRef.current = tipo;
      contentTranslateX.value = direction * 24;
      contentOpacity.value = 0;
      contentTranslateX.value = withTiming(0, { duration: 220 });
      contentOpacity.value = withTiming(1, { duration: 220 });
    }
  }, [tipo]);

  const contentAnimStyle = useAnimatedStyle(() => ({
    opacity: contentOpacity.value,
    transform: [{ translateX: contentTranslateX.value }],
  }));

  useEffect(() => {
    if (!esCompartida || !currentHousehold) return;
    let cancelled = false;
    HouseholdService.getMembers(currentHousehold.id)
      .then((members) => {
        if (cancelled) return;
        const accepted = members.filter((m) => m.estado === 'aceptado');
        setHouseholdMemberCount(accepted.length);
      })
      .catch(() => { if (!cancelled) setHouseholdMemberCount(null); });
    return () => { cancelled = true; };
  }, [esCompartida, currentHousehold]);

  useEffect(() => {
    if (!ahorroMode) return;
    GoalService.getAhorroCategoryId().then(setAhorroId).catch(() => {});
  }, [ahorroMode]);

  useEffect(() => {
    if (!ahorroMode || !ahorroId || selectedParentId === ahorroId) return;
    const cat = categories.find((c) => c.id === ahorroId);
    if (cat) handleCategorySelect(cat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahorroMode, ahorroId, categories]);

  // Desde el detalle de un objetivo: queda elegido ese objetivo (una sola vez).
  const objetivoApplied = useRef(false);
  useEffect(() => {
    if (!ahorroMode || !params.objetivo || objetivoApplied.current) return;
    const sub = subcategories.find((c) => c.id === params.objetivo);
    if (!sub) return;
    objetivoApplied.current = true;
    handleSubcatSelect(sub);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahorroMode, params.objetivo, subcategories]);

  async function loadCategories() {
    if (!user) return;
    try {
      const data = await CategoryService.getForUser(user.id, tipo);
      setCategories(data);
    } catch { /* silent */ }
  }

  const subRowStyle = useAnimatedStyle(() => ({
    opacity: subRowOpacity.value,
    transform: [{ translateY: (1 - subRowOpacity.value) * 6 }],
  }));

  async function handleCategorySelect(cat: Category) {
    if (ahorroMode && selectedParentId === cat.id) return;
    if (selectedParentId === cat.id) {
      setSelectedParentId(null);
      setCategoriaId(null);
      setSubcatId(null);
      setSubcategories([]);
      subRowOpacity.value = withTiming(0, { duration: 160 });
      return;
    }
    setSelectedParentId(cat.id);
    setCategoriaId(cat.id);
    setSubcatId(null);
    setSubcategories([]);
    subRowOpacity.value = withTiming(0, { duration: 100 });
    try {
      const subs = await CategoryService.getSubcategories(cat.id);
      setSubcategories(subs);
      if (subs.length > 0) subRowOpacity.value = withTiming(1, { duration: 200 });
    } catch { /* silent */ }
  }

  function handleSubcatSelect(sub: Category) {
    if (subcatId === sub.id) {
      setSubcatId(null);
      setCategoriaId(selectedParentId);
    } else {
      setSubcatId(sub.id);
      setCategoriaId(sub.id);
    }
  }

  // ── Confirmación al guardar (pantalla breve con dato útil del mes) ──────
  const [confirmation, setConfirmation] = useState<SaveConfirmationData | null>(null);
  const money = (n: number) => formatCurrency(n, user?.moneda_preferida ?? 'ARS');
  const parentIsAhorro = categories.some((c) => c.id === selectedParentId && c.es_sistema && c.nombre === 'Ahorro');
  const categoryName = (id: string) => [...categories, ...subcategories].find((c) => c.id === id)?.nombre ?? 'Sin categoría';
  const methodName = () => paymentMethods.find((m) => m.id === paymentMethodId)?.nombre ?? '';

  /** Muestra la confirmación ya; el dato útil llega cuando termina la consulta. */
  function showConfirmation(base: Omit<SaveConfirmationData, 'insight'>, insight?: Promise<string | null>) {
    setConfirmation({ ...base, insight: null });
    insight
      ?.then((text) => { if (text) setConfirmation((c) => (c ? { ...c, insight: text } : c)); })
      .catch(() => { /* sin dato útil: la confirmación se muestra igual */ });
  }

  /** Después de guardar: no recordar más por hoy (si es nuevo) y avisar si se cruzó un presupuesto. */
  function syncNotifications(isNew: boolean) {
    if (!user) return;
    const u = user;
    // El permiso se pide con el primer movimiento; los avisos se programan después.
    const ask = isNew ? NotificationService.askOnFirstUse(u.id) : Promise.resolve();
    ask.finally(() => {
      if (isNew) DailyReminderService.sync(u.id, DailyReminderService.isEnabled(u.notificaciones_config), { registeredToday: true });
      AlertsService.sync(u, currentHousehold?.id ?? null);
    });
  }

  async function handleSave() {
    if (!categoriaId) {
      notifyError('Elegí una categoría para continuar');
      return;
    }
    // Un aporte a Ahorro a secas no sumaría a ningún objetivo.
    if (parentIsAhorro && !subcatId) {
      notifyError(subcategories.length > 0 ? 'Elegí a qué objetivo va' : 'Primero creá un objetivo en Presupuestos');
      return;
    }
    const montoNum = parseFloat(monto.replace(/\./g, '').replace(',', '.'));
    if (isNaN(montoNum) || montoNum <= 0) {
      notifyError('Ingresá un monto mayor a cero');
      return;
    }
    if (!paymentMethodId) {
      notifyError('Elegí un método de pago');
      return;
    }
    AsyncStorage.setItem(LAST_PAYMENT_METHOD_KEY, paymentMethodId).catch(() => {});

    // Recurrente: no crea una transacción — crea una plantilla, que va a
    // generar sola una ocurrencia pendiente cada período (ver Recurrentes).
    if (esRecurrente && !editId) {
      if (frecuencia === 'anual' && !mesDelAnio) {
        notifyError('Elegí el mes para la recurrente anual');
        return;
      }
      const templateResult = CreateRecurringTemplateSchema.safeParse({
        household_id: compartida ? (currentHousehold?.id ?? null) : null,
        user_id: compartida ? null : (user?.id ?? null),
        tipo,
        monto: montoNum,
        moneda: user?.moneda_preferida ?? 'ARS',
        categoria_id: categoriaId,
        payment_method_id: paymentMethodId,
        descripcion: descripcion || null,
        frecuencia,
        dia_del_mes: day,
        mes_del_anio: frecuencia === 'anual' ? mesDelAnio : null,
        monto_variable: montoVariable,
      });
      if (!templateResult.success) {
        notifyError(templateResult.error.errors[0]?.message ?? 'Datos inválidos');
        return;
      }

      setIsLoading(true);
      try {
        await RecurringService.createTemplate(templateResult.data);
        await haptic.success();
        showConfirmation(
          {
            title: 'Recurrente creada',
            amount: `${montoVariable ? '~' : ''}${money(montoNum)}`,
            color: accentColor,
            detail: `${categoryName(categoriaId)} · ${frecuencia === 'anual' ? 'todos los años' : `todos los meses, día ${day}`}`,
          },
          Promise.resolve('Cuando llegue la fecha te la vamos a pedir confirmar.'),
        );
      } catch (planErr) {
        if (handlePlanLimitError(planErr)) return;
        notifyError('No se pudo crear la recurrente');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const fechaStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    // Compra en cuotas: no es una transacción suelta sino un plan que genera
    // una transacción por cuota (ver spec en CLAUDE.md).
    if (enCuotas && user && tarjetaCredito) {
      const cuotaNum = montoCuota.trim() ? parseFloat(montoCuota.replace(/\./g, '').replace(',', '.')) : null;
      if (!sinInteres && (cuotaNum == null || !Number.isFinite(cuotaNum) || cuotaNum <= 0)) {
        notifyError('Ingresá el monto de cada cuota');
        return;
      }

      setIsLoading(true);
      try {
        await InstallmentsService.create(
          {
            payment_method_id: tarjetaCredito.id,
            categoria_id: categoriaId,
            descripcion: descripcion || null,
            moneda: user.moneda_preferida ?? 'ARS',
            monto_total: montoNum,
            monto_final: sinInteres ? null : cuotaNum! * cuotas,
            cantidad_cuotas: cuotas,
            sin_interes: sinInteres,
            fecha_compra: fechaStr,
            dia_cierre: tarjetaCredito.dia_cierre,
            dia_vencimiento: tarjetaCredito.dia_vencimiento,
          },
          user.id,
        );
        syncNotifications(true);
        await haptic.success();
        const montoCadaCuota = sinInteres ? montoNum / cuotas : cuotaNum!;
        let primeraCuota: string | null = null;
        try {
          primeraCuota = installmentDates(fechaStr, tarjetaCredito.dia_cierre, tarjetaCredito.dia_vencimiento, 1)[0] ?? null;
        } catch { /* sin fecha: no se muestra el dato */ }
        showConfirmation(
          {
            title: 'Compra en cuotas guardada',
            amount: `−${money(sinInteres ? montoNum : montoCadaCuota * cuotas)}`,
            color: accentColor,
            detail: `${cuotas} cuotas de ${money(montoCadaCuota)} · ${tarjetaCredito.nombre}`,
          },
          Promise.resolve(primeraCuota ? `La primera cuota se paga ${monthPhrase(primeraCuota)}.` : null),
        );
      } catch (planErr) {
        if (handlePlanLimitError(planErr)) return;
        notifyError('No se pudo guardar la compra en cuotas');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Un solo pago con tarjeta de crédito también tiene que caer en el resumen
    // (cierre) y contarse en el mes que se paga (vencimiento) — si no, un gasto
    // en "1 pago" quedaría en el mes de la compra mientras que una cuota de la
    // MISMA tarjeta cae varios meses después, lo cual es inconsistente y
    // descuadra cualquier total "a pagar este mes" por tarjeta.
    let fechaFinal = fechaStr;
    if (!editId && tipo === 'egreso' && tarjetaCredito) {
      try {
        fechaFinal = installmentDates(fechaStr, tarjetaCredito.dia_cierre, tarjetaCredito.dia_vencimiento, 1)[0]!;
      } catch { /* fecha inválida: se deja la seleccionada */ }
    }

    const input = {
      tipo,
      monto: montoNum,
      moneda: user?.moneda_preferida ?? ('ARS' as const),
      categoria_id: categoriaId,
      payment_method_id: paymentMethodId,
      fecha: fechaFinal,
      descripcion: descripcion || null,
      es_recurrente: false,
      recurrencia_config: null,
      es_compartida: compartida,
      household_id: compartida ? (currentHousehold?.id ?? null) : null,
    };

    const result = CreateTransactionSchema.safeParse(input);
    if (!result.success) {
      notifyError(result.error.errors[0]?.message ?? 'Datos inválidos');
      return;
    }
    if (!user) return;

    setIsLoading(true);
    try {
      if (editId) {
        await TransactionsService.update(editId, result.data);
      } else {
        await TransactionsService.create(result.data, user.id);
      }
      syncNotifications(!editId);
      await haptic.success();

      const detail = [categoryName(categoriaId), methodName()].filter(Boolean).join(' · ');
      const signed = `${isIngreso ? '+' : '−'}${money(montoNum)}`;
      if (editId) {
        showConfirmation({ title: 'Cambios guardados', amount: signed, color: accentColor, detail });
      } else if (isIngreso) {
        const [yy, mm] = fechaFinal.split('-').map(Number);
        showConfirmation(
          { title: 'Ingreso guardado', amount: signed, color: accentColor, detail },
          TransactionsService.getMonthSummary(user.id, yy!, mm!)
            .then((sum) => `Llevás ${money(sum.totalIngresos)} de ingresos ${monthPhrase(fechaFinal)}.`),
        );
      } else {
        const cat = categoryName(categoriaId);
        showConfirmation(
          { title: 'Gasto guardado', amount: signed, color: accentColor, detail },
          TransactionsService.getCategoryMonthTotal(user.id, categoriaId, fechaFinal)
            .then((total) => `Llevás ${money(total)} en ${cat} ${monthPhrase(fechaFinal)}.`),
        );
      }
    } catch (planErr) {
      if (handlePlanLimitError(planErr)) return;
      notifyError('No se pudo guardar la transacción');
    } finally {
      setIsLoading(false);
    }
  }

  const s = styles(colors);

  if (isLoadingEdit) {
    return (
      <View style={[s.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <ScreenLoader />
      </View>
    );
  }

  function toggleTipo() {
    if (ahorroMode) return;
    haptic.light();
    setTipo((prev) => (prev === 'egreso' ? 'ingreso' : 'egreso'));
  }

  const swipeGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-10, 10])
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 40 || Math.abs(e.velocityX) > 400) {
        runOnJS(toggleTipo)();
      }
    });

  return (
    <View style={s.container}>
      {/* Bloques (pedido 2026-10-10): fondo liso (crema) y cada sección del
          formulario es una tarjeta casi sólida encima. Sin manchas de color
          ni desenfoque de fondo: hacían un brillo/aura que no gustó. */}
      <GestureDetector gesture={swipeGesture}>
        <View style={{ flex: 1 }}>
          {/* ── Header ─────────────────────────────────────────────────── */}
          <View style={[s.header, { paddingTop: insets.top + 24 }]}>
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.5 }]}
              hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>

            <View style={s.typeRow}>
              {(ahorroMode ? (['egreso'] as const) : (['egreso', 'ingreso'] as const)).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => { haptic.light(); setTipo(t); }}
                  style={[s.typeTab, tipo === t && { borderBottomColor: accentColor, borderBottomWidth: 2 }]}
                >
                  <Text style={[s.typeLabel, { color: tipo === t ? accentColor : colors.textTertiary }]}>
                    {ahorroMode ? 'Aporte a ahorro' : t === 'ingreso' ? 'Ingreso' : 'Egreso'}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={{ width: 36 }} />
          </View>

          {/* hairline */}
          <View style={[s.hairline, { backgroundColor: colors.border }]} />

          <ScrollView
            contentContainerStyle={s.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
          <Animated.View style={contentAnimStyle}>
        {/* ── Monto ────────────────────────────────────────────────────── */}
        <View style={s.amountSection}>
          <Text style={[s.currencySymbol, { color: colors.textTertiary }]}>{currencySymbol}</Text>
          <TextInput
            ref={amountRef}
            style={[s.amountInput, { color: accentColor }]}
            placeholder="0"
            placeholderTextColor={colors.border}
            value={monto}
            onChangeText={(t) => setMonto(formatAmountInput(t))}
            keyboardType="decimal-pad"
            onBlur={() => {}}
          />
        </View>

        {esRecurrente && montoVariable && (
          <Text style={[s.fieldLabel, { color: colors.textTertiary, textAlign: 'center', marginBottom: 14 }]}>
            MONTO ESTIMADO
          </Text>
        )}

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Categorías ───────────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>CATEGORÍA</Text>
          <View style={s.categoryGrid}>
            {(ahorroMode ? categories.filter((c) => c.id === ahorroId) : categories).map((cat) => {
              const active = selectedParentId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  style={[
                    s.categoryChip,
                    { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface },
                  ]}
                  onPress={() => handleCategorySelect(cat)}
                >
                  <Ionicons name={resolveCategoryIcon(cat.icono)} size={14} color={active ? '#FAF7F2' : colors.textSecondary} />
                  <Text style={[s.categoryLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                    {cat.nombre}
                  </Text>
                </Pressable>
              );
            })}

            {/* (+) Nueva categoría — no en modo ahorro: la categoría es fija */}
            {!ahorroMode && <Pressable
              style={[s.categoryChip, s.categoryChipNew, { borderColor: colors.border }]}
              onPress={() => router.push('/categories' as Parameters<typeof router.push>[0])}
            >
              <Ionicons name="add" size={14} color={colors.textTertiary} />
              <Text style={[s.categoryLabel, { color: colors.textTertiary }]}>Nueva</Text>
            </Pressable>}
          </View>

          {subcategories.length > 0 && (
            <Animated.View style={[{ marginTop: 12 }, subRowStyle]}>
              <Text style={[s.fieldLabel, { color: colors.textTertiary, marginBottom: 8 }]}>{parentIsAhorro ? 'OBJETIVO' : 'SUBCATEGORÍA'}</Text>
              <View style={s.categoryGrid}>
                {subcategories.map((sub) => {
                  const active = subcatId === sub.id;
                  return (
                    <Pressable
                      key={sub.id}
                      style={[
                        s.categoryChip,
                        { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface },
                      ]}
                      onPress={() => handleSubcatSelect(sub)}
                    >
                      <Ionicons name={resolveCategoryIcon(sub.icono)} size={12} color={active ? '#FAF7F2' : colors.textSecondary} />
                      <Text style={[s.categoryLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                        {sub.nombre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          )}
        </View>

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Descripción ──────────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>DESCRIPCIÓN</Text>
          <TextInput
            style={[s.input, { borderColor: colors.border, color: colors.textPrimary, backgroundColor: colors.surface }]}
            placeholder="Opcional"
            placeholderTextColor={colors.textTertiary}
            value={descripcion}
            onChangeText={setDescripcion}
            onBlur={() => {}}
          />
        </View>

        {/* ── Fecha ────────────────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>FECHA</Text>
          <Pressable
            style={[s.fieldRow, { borderColor: colors.border, backgroundColor: colors.surface }]}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={[s.fieldRowText, { color: colors.textPrimary }]}>{formattedDate}</Text>
            <Ionicons name="calendar-outline" size={16} color={colors.textTertiary} />
          </Pressable>
        </View>

        {/* ── Método de pago ───────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>MÉTODO DE PAGO</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {paymentMethods.map((m) => {
              const active = paymentMethodId === m.id;
              return (
                <Pressable
                  key={m.id}
                  style={[
                    s.chipSmall,
                    { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface },
                  ]}
                  onPress={() => setPaymentMethodId(m.id)}
                >
                  <Text style={[s.chipSmallLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                    {m.nombre}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[s.chipSmall, s.categoryChipNew, { borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 4 }]}
              onPress={() => router.push('/payment-methods' as Parameters<typeof router.push>[0])}
            >
              <Ionicons name="add" size={12} color={colors.textTertiary} />
              <Text style={[s.chipSmallLabel, { color: colors.textTertiary }]}>Nuevo</Text>
            </Pressable>
          </ScrollView>
        </View>

        {/* ── Cuotas (solo egresos con tarjeta de crédito) ──────────────── */}
        {permiteCuotas && (
          <>
            <View style={[s.hairline, { backgroundColor: colors.border }]} />
            <View style={s.section}>
              <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>CUOTAS</Text>
              <View style={s.cuotaRow}>
                {[1, 3, 6, 12].map((n) => {
                  const active = cuotas === n && !cuotasOtra;
                  return (
                    <Pressable
                      key={n}
                      style={[s.cuotaChip, { borderColor: active ? accentColor : colors.border, backgroundColor: active ? accentColor : colors.surface }]}
                      onPress={() => { setCuotas(n); setCuotasOtra(''); }}
                    >
                      <Text style={[s.cuotaChipLabel, { color: active ? '#FAF7F2' : colors.textSecondary }]}>
                        {n === 1 ? '1 pago' : `${n}`}
                      </Text>
                    </Pressable>
                  );
                })}
                <TextInput
                  style={[s.cuotaOtra, { borderColor: cuotasOtra ? accentColor : colors.border, color: colors.textPrimary, backgroundColor: colors.surface }]}
                  placeholder="Otra"
                  placeholderTextColor={colors.textTertiary}
                  value={cuotasOtra}
                  onChangeText={(t) => {
                    const clean = t.replace(/\D/g, '').slice(0, 2);
                    setCuotasOtra(clean);
                    const n = Number(clean);
                    if (n >= 1 && n <= 60) setCuotas(n);
                  }}
                  keyboardType="number-pad"
                  onBlur={() => {}}
                />
              </View>

              {enCuotas && (
                <>
                  <View style={[s.switchRow, { marginTop: 14 }]}>
                    <Text style={[s.switchLabel, { color: colors.textPrimary }]}>Sin interés</Text>
                    <AppSwitch activeColor={accentColor}
                      value={sinInteres}
                      onValueChange={setSinInteres}
                      ios_backgroundColor={colors.border}
                    />
                  </View>

                  {!sinInteres && (
                    <View style={{ marginTop: 12, gap: 10 }}>
                      <View>
                        <Text style={[s.fieldLabel, { color: colors.textTertiary, marginBottom: 6 }]}>MONTO DE CADA CUOTA</Text>
                        <View style={[s.fieldRow, { justifyContent: 'flex-start', gap: 6, borderColor: colors.border, backgroundColor: colors.surface }]}>
                          <Text style={{ fontSize: 15, color: colors.textSecondary }}>{currencySymbol}</Text>
                          <TextInput
                            style={{ flex: 1, fontSize: 15, color: colors.textPrimary, padding: 0 }}
                            placeholder="0"
                            placeholderTextColor={colors.textTertiary}
                            value={montoCuota}
                            onChangeText={(t) => setMontoCuota(formatAmountInput(t))}
                            keyboardType="decimal-pad"
                            onBlur={() => {}}
                          />
                        </View>
                        <Text style={[s.cuotaHint, { color: colors.textTertiary, marginTop: 6 }]}>
                          Es lo que figura en el ticket o el posnet — Fiaka calcula el total.
                        </Text>
                      </View>
                    </View>
                  )}

                  <Text style={[s.cuotaHint, { color: colors.textSecondary }]}>
                    {cuotaPreview}
                  </Text>
                </>
              )}

              {!enCuotas && !!unPagoPreview && (
                <Text style={[s.cuotaHint, { color: colors.textSecondary }]}>
                  {unPagoPreview}
                </Text>
              )}
            </View>
          </>
        )}

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Personal / Hogar ─────────────────────────────────────────── */}
        {currentHousehold && tipo === 'egreso' && (
          <>
            <View style={s.section}>
              <Text style={[s.fieldLabel, { color: colors.textTertiary }]}>TIPO</Text>
              <View style={[s.pillToggle, { borderColor: colors.border }]}>
                <Pressable
                  style={[s.pillOption, !esCompartida && { backgroundColor: colors.surfaceElevated }]}
                  onPress={() => { haptic.light(); setEsCompartida(false); }}
                >
                  <Text style={[s.pillOptionLabel, { color: !esCompartida ? colors.textPrimary : colors.textSecondary }]}>
                    Personal
                  </Text>
                </Pressable>
                <Pressable
                  style={[s.pillOption, esCompartida && { backgroundColor: colors.surfaceElevated }]}
                  onPress={() => { haptic.light(); setEsCompartida(true); }}
                >
                  <Text style={[s.pillOptionLabel, { color: esCompartida ? colors.textPrimary : colors.textSecondary }]}>
                    {householdName}
                  </Text>
                </Pressable>
              </View>
              {esCompartida && (
                <Text style={[s.fieldNote, { color: colors.textSecondary }]}>
                  {householdMemberCount === null
                    ? `Se registrará en el hogar ${householdName}`
                    : householdMemberCount <= 1
                      ? `Sos el único miembro de ${householdName} — este gasto no se divide con nadie`
                      : `Se divide entre los ${householdMemberCount} miembros de ${householdName} (~${Math.round(100 / householdMemberCount)}% cada uno)`}
                </Text>
              )}
            </View>
            <View style={[s.hairline, { backgroundColor: colors.border }]} />
          </>
        )}

        {/* ── Recurrente ───────────────────────────────────────────────────
            Solo al crear: esto arma una PLANTILLA, no esta transacción — no
            tiene sentido convertir una transacción ya existente en una. */}
        {!editId && (
          <View style={s.section}>
            <View style={s.switchRow}>
              <Text style={[s.switchLabel, { color: colors.textPrimary }]}>Recurrente</Text>
              <AppSwitch activeColor={accentColor}
                value={esRecurrente}
                onValueChange={setEsRecurrente}
                ios_backgroundColor={colors.border}
              />
            </View>
            {esRecurrente && (
              <>
                <Text style={[s.fieldNote, { color: colors.textSecondary, marginTop: 4 }]}>
                  No se carga ahora — va a aparecer sola para confirmar cada período, en Inicio y en Recurrentes
                </Text>
                <View style={[s.frecuenciaRow, { marginTop: 12 }]}>
                  {(['mensual', 'anual'] as const).map((f) => (
                    <Pressable
                      key={f}
                      style={[
                        s.frecuenciaBtn,
                        { borderColor: frecuencia === f ? accentColor : colors.border, backgroundColor: frecuencia === f ? accentColor : colors.surface },
                      ]}
                      onPress={() => setFrecuencia(f)}
                    >
                      <Text style={[s.frecuenciaLabel, { color: frecuencia === f ? '#FAF7F2' : colors.textSecondary }]}>
                        {f === 'mensual' ? 'Mensual' : 'Anual'}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {frecuencia === 'anual' && (
                  <View style={[s.frecuenciaRow, { marginTop: 8, flexWrap: 'wrap' }]}>
                    {MONTHS.map((label, i) => (
                      <Pressable
                        key={label}
                        style={[
                          s.frecuenciaBtn,
                          { borderColor: mesDelAnio === i + 1 ? accentColor : colors.border, backgroundColor: mesDelAnio === i + 1 ? accentColor : colors.surface, flexBasis: '22%' },
                        ]}
                        onPress={() => setMesDelAnio(i + 1)}
                      >
                        <Text style={[s.frecuenciaLabel, { color: mesDelAnio === i + 1 ? '#FAF7F2' : colors.textSecondary }]}>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}

                <View style={[s.switchRow, { marginTop: 12 }]}>
                  <Text style={[s.switchLabel, { color: colors.textPrimary, fontSize: 14 }]}>El monto varía cada mes</Text>
                  <AppSwitch activeColor={accentColor}
                    value={montoVariable}
                    onValueChange={setMontoVariable}
                    ios_backgroundColor={colors.border}
                  />
                </View>
                {montoVariable && (
                  <Text style={[s.cuotaHint, { color: colors.textTertiary, marginTop: 6 }]}>
                    Cargá un monto estimado. Cada mes te pedimos confirmar el monto real, y te sugerimos el último que confirmaste.
                  </Text>
                )}
              </>
            )}
          </View>
        )}

        <View style={[s.hairline, { backgroundColor: colors.border }]} />

        {/* ── Guardar ──────────────────────────────────────────────────── */}
        <Pressable
          style={({ pressed }) => [s.saveBtn, { backgroundColor: accentColor, borderColor: colors.glassBorderSoft }, pressed && { opacity: 0.85 }]}
          onPress={handleSave}
          disabled={isLoading}
        >
          {isLoading
            ? <Spinner color="#FAF7F2" />
            : <Text style={s.saveBtnLabel}>
                {editId ? 'Guardar cambios' : esRecurrente ? 'Crear recurrente' : ahorroMode ? 'Guardar aporte' : isIngreso ? 'Guardar ingreso' : 'Guardar egreso'}
              </Text>
          }
        </Pressable>

        <View style={{ height: 32 }} />
          </Animated.View>
          </ScrollView>
        </View>
      </GestureDetector>

      <SaveConfirmation data={confirmation} onDone={() => router.back()} />

      <DatePickerModal
        visible={showDatePicker}
        day={day}
        month={month}
        year={year}
        onConfirm={(d, m, y) => { setDay(d); setMonth(m); setYear(y); setShowDatePicker(false); }}
        onCancel={() => setShowDatePicker(false)}
        colors={colors}
      />
    </View>
  );
}

// ─── Date Picker ─────────────────────────────────────────────────────────────

function DatePickerModal({
  visible, day, month, year, onConfirm, onCancel, colors,
}: {
  visible: boolean;
  day: number; month: number; year: number;
  onConfirm: (d: number, m: number, y: number) => void;
  onCancel: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const [selDay, setSelDay] = useState(day);
  const [selMonth, setSelMonth] = useState(month);
  const [selYear, setSelYear] = useState(year);

  const currentYear = new Date().getFullYear();
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 4 + i);

  useEffect(() => {
    if (visible) { setSelDay(day); setSelMonth(month); setSelYear(year); }
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: Spacing[4] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing[4] }}>
            <Pressable onPress={onCancel}>
              <Text style={{ fontSize: 15, color: colors.textSecondary, fontFamily: FontFamily.medium }}>Cancelar</Text>
            </Pressable>
            <Text style={{ fontSize: 15, color: colors.textPrimary, fontFamily: FontFamily.semiBold }}>Fecha</Text>
            <Pressable onPress={() => onConfirm(selDay, selMonth, selYear)}>
              <Text style={{ fontSize: 15, color: colors.primary, fontFamily: FontFamily.semiBold }}>Listo</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', height: ITEM_HEIGHT * 5 }}>
            <PickerColumn data={days} selected={selDay} onSelect={setSelDay} renderItem={(d) => String(d).padStart(2, '0')} colors={colors} />
            <PickerColumn data={MONTHS.map((_, i) => i)} selected={selMonth} onSelect={setSelMonth} renderItem={(i) => MONTHS[i] ?? ''} colors={colors} />
            <PickerColumn data={years} selected={selYear} onSelect={setSelYear} renderItem={(y) => String(y)} colors={colors} />
          </View>
        </View>
      </View>
      {/* Aviso dentro del Modal: el de la raíz queda detrás en Android. */}
      <Toast />
    </Modal>
  );
}

function PickerColumn<T extends number>({
  data, selected, onSelect, renderItem, colors,
}: {
  data: T[];
  selected: T;
  onSelect: (v: T) => void;
  renderItem: (v: T) => string;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const ref = useRef<FlatList>(null);
  const selectedIndex = data.indexOf(selected);

  useEffect(() => {
    if (ref.current && selectedIndex >= 0) {
      ref.current.scrollToIndex({ index: selectedIndex, animated: false, viewPosition: 0.5 });
    }
  }, []);

  return (
    <FlatList
      ref={ref}
      data={data}
      keyExtractor={(item) => String(item)}
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_HEIGHT}
      decelerationRate="fast"
      getItemLayout={(_, index) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index })}
      renderItem={({ item }) => (
        <Pressable
          style={{ height: ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => onSelect(item)}
        >
          <Text style={{
            fontSize: 15,
            fontFamily: item === selected ? FontFamily.monoBold : FontFamily.mono,
            color: item === selected ? colors.textPrimary : colors.textTertiary,
          }}>
            {renderItem(item)}
          </Text>
        </Pressable>
      )}
    />
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },

    // Header
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 0,
    },
    closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },

    typeRow: { flexDirection: 'row' },
    typeTab: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    typeLabel: { fontSize: 15, fontFamily: FontFamily.semiBold },

    // Con las tarjetas, las líneas separadoras no hacen falta.
    hairline: { height: 0 },

    // Scroll content
    content: { paddingTop: 12, paddingBottom: 24, paddingHorizontal: 16, gap: 0 },

    // Each section has its own padding
    // Tarjeta casi sólida sobre el fondo desenfocado. paddingHorizontal 20 a
    // propósito: las filas de chips que se desplazan usan marginHorizontal -20
    // y así llegan justo al borde de la tarjeta.
    section: {
      paddingHorizontal: 20,
      paddingVertical: 16,
      gap: 10,
      marginBottom: 12,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.glassStrong,
      overflow: 'hidden',
    },

    // Amount hero
    amountSection: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      paddingHorizontal: 20,
      paddingTop: 28,
      paddingBottom: 16,
      marginTop: 20,
      marginBottom: 12,
      borderRadius: 26,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.glassStrong,
    },
    currencySymbol: { fontSize: 22, fontFamily: FontFamily.medium, paddingBottom: 22 },
    amountInput: {
      flex: 1,
      fontSize: 44,
      fontFamily: FontFamily.bold,
      letterSpacing: -2,
      ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
    },

    // Field label overline
    fieldLabel: {
      fontSize: 12,
      fontFamily: FontFamily.semiBold,
      letterSpacing: 1.2,
    },

    // Categories
    categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    categoryChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    categoryChipNew: {
      borderStyle: 'dashed',
    },
    categoryLabel: { fontSize: 13, fontFamily: FontFamily.medium },

    // Text input
    input: {
      borderWidth: 0.5,
      borderRadius: 4,
      paddingHorizontal: 16,
      paddingVertical: 15,
      fontSize: 16,
      fontFamily: FontFamily.regular,
    },

    // Date / generic field row
    fieldRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderWidth: 0.5,
      borderRadius: 4,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    fieldRowText: { fontSize: 15, fontFamily: FontFamily.regular },
    fieldNote: { fontSize: 12, fontFamily: FontFamily.regular, marginTop: 4 },

    // Payment method chips
    chipSmall: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    chipSmallLabel: { fontSize: 12, fontFamily: FontFamily.medium },

    // Personal / Hogar pill toggle
    pillToggle: {
      flexDirection: 'row',
      borderWidth: 0.5,
      borderRadius: 4,
      overflow: 'hidden',
      alignSelf: 'flex-start',
    },
    pillOption: { paddingHorizontal: 16, paddingVertical: 8 },
    pillOptionLabel: { fontSize: 13, fontFamily: FontFamily.medium },

    // Recurrente
    switchRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    switchLabel: { fontSize: 15, fontFamily: FontFamily.regular },

    // Cuotas
    cuotaRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    cuotaChip: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 4,
      borderWidth: 0.5,
      minWidth: 44,
      alignItems: 'center',
    },
    cuotaChipLabel: { fontSize: 13, fontFamily: FontFamily.medium },
    cuotaOtra: {
      width: 64,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: 4,
      borderWidth: 0.5,
      fontSize: 13,
      fontFamily: FontFamily.medium,
      textAlign: 'center',
    },
    cuotaHint: { fontSize: 12, fontFamily: FontFamily.regular, marginTop: 12, lineHeight: 17 },

    frecuenciaRow: { flexDirection: 'row', gap: 8 },
    frecuenciaBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 10,
      borderRadius: 4,
      borderWidth: 0.5,
    },
    frecuenciaLabel: { fontSize: 13, fontFamily: FontFamily.medium },

    // Save
    // Botón de la versión de vidrio (pedido 2026-10-10, "con el brillo"):
    // color del tipo apenas translúcido + borde claro, alineado con las tarjetas.
    saveBtn: {
      marginTop: 8,
      paddingVertical: 16,
      borderRadius: 16,
      borderWidth: 1,
      alignItems: 'center',
    },
    saveBtnLabel: { fontSize: 16, fontFamily: FontFamily.semiBold, color: '#FAF7F2' },
  });
