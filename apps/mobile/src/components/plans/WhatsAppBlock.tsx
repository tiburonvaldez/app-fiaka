import { StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { PF, PW } from './paywallTheme';

const WAVE = [6, 12, 18, 10, 22, 14, 8, 16, 20, 12, 7, 15, 19, 11, 6, 13, 17, 9];

function Ticks() {
  return <Ionicons name="checkmark-done" size={14} color={PW.check} />;
}

function Meta({ time, sent }: { time: string; sent?: boolean }) {
  return (
    <View style={s.meta}>
      <Text style={s.time}>{time}</Text>
      {sent && <Ticks />}
    </View>
  );
}

/** "Cargá por WhatsApp": lo más importante de Premium, tiene que entenderse de un vistazo. */
export function WhatsAppBlock() {
  return (
    <View style={s.card}>
      <View style={s.header}>
        <View style={s.icon}>
          <Ionicons name="logo-whatsapp" size={22} color={PW.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Cargá por WhatsApp</Text>
          <Text style={s.subtitle}>Escribí o mandá un audio. Se anota solo.</Text>
        </View>
      </View>

      <View style={s.panel} accessible accessibilityLabel="Ejemplo: mandás café 2500 y fiaka anota Café 2.500 pesos en Comida. Mandás un audio diciendo pagué la luz, 18 mil, y anota Luz 18.000 pesos en Servicios.">
        <View style={[s.bubble, s.sent]}>
          <Text style={s.msg}>café 2500</Text>
          <Meta time="13:02" sent />
        </View>
        <View style={[s.bubble, s.received]}>
          <Text style={s.msg}>{'✓ Café $ 2.500 en Comida'}</Text>
          <Meta time="13:02" />
        </View>
        <View style={[s.bubble, s.sent, s.voice]}>
          <View style={s.voiceRow}>
            <View style={s.play}>
              <Ionicons name="play" size={14} color={PW.white} />
            </View>
            <View style={s.wave}>
              {WAVE.map((h, i) => (
                <View key={i} style={[s.bar, { height: h }]} />
              ))}
            </View>
          </View>
          <Text style={s.transcript}>“pagué la luz, 18 mil”</Text>
          <View style={s.voiceFoot}>
            <Text style={s.time}>0:04</Text>
            <Meta time="13:05" sent />
          </View>
        </View>
        <View style={[s.bubble, s.received]}>
          <Text style={s.msg}>{'✓ Luz $ 18.000 en Servicios'}</Text>
          <Meta time="13:05" />
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: PW.waCard, borderRadius: 16, padding: 14, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: PW.wa, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: PF.bold, fontSize: 18, color: PW.white },
  subtitle: { fontFamily: PF.medium, fontSize: 14, color: PW.white70, marginTop: 2 },
  panel: { backgroundColor: PW.waPanel, borderRadius: 12, padding: 10, gap: 6 },
  bubble: { maxWidth: '82%', borderRadius: 10, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4 },
  sent: { alignSelf: 'flex-end', backgroundColor: PW.waSent },
  received: { alignSelf: 'flex-start', backgroundColor: PW.white },
  msg: { fontFamily: PF.medium, fontSize: 14, color: PW.ink },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3, marginTop: 1 },
  time: { fontFamily: PF.medium, fontSize: 11, color: PW.ink3, fontVariant: ['tabular-nums'] },
  voice: { width: '78%' },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2 },
  play: { width: 28, height: 28, borderRadius: 14, backgroundColor: PW.green, alignItems: 'center', justifyContent: 'center' },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 24 },
  bar: { flex: 1, borderRadius: 1, backgroundColor: PW.green, opacity: 0.55 },
  transcript: { fontFamily: PF.medium, fontSize: 13, color: PW.ink2, marginTop: 4 },
  voiceFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
