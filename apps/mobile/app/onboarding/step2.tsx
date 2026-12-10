import { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';

import { EntryButton, EntryField, EntryScreen, SheetFooter, entryStyles, rise } from '@/src/components/entry/EntryUI';
import { useAuthStore } from '@/src/stores/auth.store';
import { HouseholdService } from '@/src/services/household.service';
import { useHouseholdStore } from '@/src/stores/household.store';
import { useTheme } from '@/src/hooks/useTheme';
import { FontFamily } from '@/src/theme';
import { notifyError, notifyInfo } from '@/src/utils/notify';

type Props = { onNext: () => void; onBack: () => void };
type Pick = 'crear' | 'unirme' | 'no';
type IconName = React.ComponentProps<typeof Ionicons>['name'];

const OPTIONS: { id: Pick; title: string; sub: string; icon: IconName }[] = [
  { id: 'crear', title: 'Crear un hogar', sub: 'Invitás a los demás con un código.', icon: 'home-outline' },
  { id: 'unirme', title: 'Tengo un código', sub: 'Alguien ya lo creó y te invitó.', icon: 'key-outline' },
  { id: 'no', title: 'Ahora no', sub: 'Lo armás cuando quieras desde Hogar.', icon: 'remove-outline' },
];
const CTA: Record<Pick, string> = { crear: 'Crear hogar y terminar', unirme: 'Unirme y terminar', no: 'Terminar' };

export default function OnboardingStep2({ onNext, onBack }: Props) {
  const { colors } = useTheme();
  const { user } = useAuthStore();
  const { setCurrentHousehold } = useHouseholdStore();
  const [pick, setPick] = useState<Pick>('crear');
  const firstName = (user?.apodo || user?.nombre || '').split(' ')[0];
  const [householdName, setHouseholdName] = useState(firstName ? `Casa de ${firstName}` : '');
  const [inviteCode, setInviteCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  async function handleCreate() {
    if (!user) return;
    if (!householdName.trim()) { notifyError('Ponele un nombre al hogar'); return; }
    setIsLoading(true);
    try {
      const household = await HouseholdService.create({ nombre: householdName.trim() }, user.id);
      setCurrentHousehold(household);
      onNext();
    } catch {
      notifyError('No se pudo crear el hogar');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleJoin() {
    if (!user) return;
    if (!inviteCode.trim()) { notifyError('Escribí el código que te pasaron'); return; }
    setIsLoading(true);
    try {
      const result = await HouseholdService.joinByCode(inviteCode.trim(), user.id);
      if (result.pendingApproval) {
        notifyInfo('Solicitud enviada — el admin del hogar debe aprobar tu ingreso');
        onNext();
      } else {
        setCurrentHousehold(result.household);
        onNext();
      }
    } catch (error) {
      notifyError(error instanceof Error ? error.message : 'Código inválido');
    } finally {
      setIsLoading(false);
    }
  }

  function handleFinish() {
    if (pick === 'crear') handleCreate();
    else if (pick === 'unirme') handleJoin();
    else onNext();
  }

  return (
    <EntryScreen
      step={4}
      onBack={onBack}
      title="¿Compartís gastos con alguien?"
      topExtra={
        <View style={s.people}>
          <View style={s.avatars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[s.av, { backgroundColor: colors.onBrandSurface }]}><Text style={[s.avText, { color: colors.entryMid }]}>{(firstName || 'A').charAt(0).toUpperCase()}</Text></View>
            <View style={[s.av, s.avOverlap, { backgroundColor: colors.accentAmber }]}><Text style={[s.avText, { color: colors.brandDeep }]}>T</Text></View>
            <View style={[s.av, s.avOverlap, { backgroundColor: colors.entryMid, borderWidth: 1.5, borderColor: colors.onBrandMuted }]}>
              <Text style={[s.avText, { color: colors.onBrandMuted }]}>+</Text>
            </View>
          </View>
          <Text style={[s.peopleText, { color: colors.onBrandMuted }]}>Pareja, familia o gente con la que vivís.</Text>
        </View>
      }
    >
      <Animated.View
        entering={rise(0)}
        style={[entryStyles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}
        accessibilityRole="radiogroup"
      >
        {OPTIONS.map((o, i) => {
          const on = pick === o.id;
          return (
            <View key={o.id} style={i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }}>
              <Pressable
                onPress={() => setPick(o.id)}
                style={[s.opt, on && { backgroundColor: colors.primaryLight }]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <View style={[s.ico, { backgroundColor: on ? colors.primary : colors.primaryLight }]}>
                  <Ionicons name={o.icon} size={22} color={on ? colors.onBrand : colors.primary} />
                </View>
                <View style={s.optText}>
                  <Text style={[s.optTitle, { color: colors.textPrimary }]}>{o.title}</Text>
                  <Text style={[s.optSub, { color: colors.textSecondary }]}>{o.sub}</Text>
                </View>
                <View style={[s.radio, { borderColor: on ? colors.primary : colors.border, borderWidth: on ? 7 : 1.5, backgroundColor: colors.surface }]} />
              </Pressable>
              {on && o.id === 'crear' && (
                <Animated.View entering={rise()} style={s.extra}>
                  <EntryField label="Nombre del hogar" value={householdName} onChangeText={setHouseholdName} placeholder="Casa de Ana" autoCapitalize="sentences" />
                </Animated.View>
              )}
              {on && o.id === 'unirme' && (
                <Animated.View entering={rise()} style={s.extra}>
                  <EntryField
                    label="Código de invitación"
                    value={inviteCode}
                    onChangeText={setInviteCode}
                    placeholder="6 números"
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus
                    inputStyle={entryStyles.num}
                  />
                </Animated.View>
              )}
            </View>
          );
        })}
      </Animated.View>

      <SheetFooter>
        <EntryButton label={CTA[pick]} onPress={handleFinish} loading={isLoading} />
      </SheetFooter>
    </EntryScreen>
  );
}

const s = StyleSheet.create({
  people: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatars: { flexDirection: 'row' },
  av: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  avOverlap: { marginLeft: -8 },
  avText: { fontFamily: FontFamily.bold, fontSize: 14 },
  peopleText: { flex: 1, fontFamily: FontFamily.regular, fontSize: 15, lineHeight: 21 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  ico: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  optText: { flex: 1, gap: 2 },
  optTitle: { fontFamily: FontFamily.semiBold, fontSize: 16 },
  optSub: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 19 },
  radio: { width: 22, height: 22, borderRadius: 11 },
  extra: { paddingHorizontal: 16, paddingBottom: 16, paddingLeft: 72 },
});
