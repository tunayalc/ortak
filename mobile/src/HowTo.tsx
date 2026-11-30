import { useEffect, useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { ChevronLeft, X } from 'lucide-react-native';
import { Button, IconButton, Text, useTheme } from './components';
import type { ConsentStorage } from './consentStore';

const KEY = 'ortak-guide';
const VERSION = '1';

// Only "seen" is stored, never anything about the meeting.
export async function guideSeen(storage: ConsentStorage) {
  try { return (await storage.get(KEY)) === VERSION; } catch { return true; }
}
export async function markGuideSeen(storage: ConsentStorage) {
  try { await storage.set(KEY, VERSION); } catch { /* shown again next launch */ }
}

export const guideSteps = [
  { art: 'where', title: 'Nerede, ne yapacaksınız?', text: 'Şehri ve ne yapmak istediğinizi seçin: kafe, restoran, sinema… Birden fazla tür seçebilirsiniz. Karar veremediyseniz “Buluşma planı” size fikir verir.' },
  { art: 'who', title: 'Kimler geliyor?', text: 'Herkesin yerini kendiniz yazın ya da bir oda kurup bağlantıyı paylaşın: herkes kendi adını ve yerini ekler, kimse başkasının konumunu görmez.' },
  { art: 'prefs', title: 'Neye önem veriyorsunuz?', text: 'Dengeli, puan, fiyat ya da yakınlık: tek dokunuşla seçin. İsterseniz isteğinizi kendi cümlenizle yazın, örneğin “Sakin ve uygun fiyatlı bir kafe olsun.”' },
  { art: 'result', title: 'Herkese uygun yeri görün', text: '“Buluşma yeri bul”a basın. ORTAK yakındaki mekânları karşılaştırır, herkesin ne kadar yol gideceğini gösterir; yol tarifini tek dokunuşla açarsınız.' },
] as const;

/** The same small drawings as the web guide, in the app's theme colors. */
export function GuideArt({ scene, width = 280 }: { scene: string; width?: number }) {
  const t = useTheme();
  const box = <Rect x={8} y={8} width={264} height={144} rx={18} fill={t.accentTint} />;
  const props = { width, height: (width * 160) / 280, viewBox: '0 0 280 160', accessible: false } as const;
  if (scene === 'where') return <Svg {...props}>
    <Defs><ClipPath id="map"><Rect x={8} y={8} width={264} height={144} rx={18} /></ClipPath></Defs>
    {box}
    <G clipPath="url(#map)">
      <Path d="M0 96 C70 76 110 120 170 90 S250 62 280 74" fill="none" stroke={t.divider} strokeWidth={10} />
      <Path d="M96 0 C104 52 82 96 110 160" fill="none" stroke={t.divider} strokeWidth={8} />
    </G>
    <Path d="M140 30c-15 0-27 12-27 27 0 20 27 46 27 46s27-26 27-46c0-15-12-27-27-27z" fill={t.primary} />
    <Circle cx={140} cy={57} r={10} fill={t.surface} />
    {([['Kafe', 26, 118], ['Restoran', 104, 124], ['Sinema', 196, 118]] as const).map(([label, x, y]) => <G key={label}>
      <Rect x={x} y={y} width={label.length * 7.4 + 22} height={24} rx={12} fill={t.surface} stroke={t.primary} strokeWidth={1.5} />
      <SvgText x={x + 11} y={y + 16} fontSize={12} fontWeight="600" fill={t.accent}>{label}</SvgText>
    </G>)}
  </Svg>;
  if (scene === 'who') {
    const people = [[52, 44, 'A'], [228, 44, 'M'], [52, 118, 'D'], [228, 118, 'E']] as const;
    return <Svg {...props}>
      {box}
      {people.map(([x, y]) => <Path key={`${x}${y}`} d={`M${x} ${y} L140 80`} stroke={t.border} strokeWidth={1.5} strokeDasharray="4 5" />)}
      <Rect x={86} y={62} width={108} height={36} rx={18} fill={t.primary} />
      <SvgText x={140} y={85} textAnchor="middle" fontSize={13} fontWeight="700" fill={t.onPrimary}>Oda bağlantısı</SvgText>
      {people.map(([x, y, initial], i) => <G key={initial}>
        <Circle cx={x} cy={y} r={19} fill={i % 2 ? t.surface : t.tint} stroke={t.primary} strokeWidth={2} />
        <SvgText x={x} y={y + 5} textAnchor="middle" fontSize={15} fontWeight="700" fill={t.accent}>{initial}</SvgText>
      </G>)}
    </Svg>;
  }
  if (scene === 'prefs') return <Svg {...props}>
    {box}
    {([['Puan', 0.62, 34], ['Fiyat', 0.82, 64], ['Yakınlık', 0.46, 94]] as const).map(([label, value, y]) => <G key={label}>
      <SvgText x={28} y={y + 4} fontSize={12} fontWeight="600" fill={t.secondary}>{label}</SvgText>
      <Rect x={92} y={y - 3} width={150} height={7} rx={3.5} fill={t.divider} />
      <Rect x={92} y={y - 3} width={150 * value} height={7} rx={3.5} fill={t.primary} />
      <Circle cx={92 + 150 * value} cy={y + 0.5} r={8} fill={t.surface} stroke={t.primary} strokeWidth={2.5} />
    </G>)}
    <Rect x={28} y={114} width={214} height={28} rx={14} fill={t.surface} stroke={t.border} />
    <SvgText x={44} y={132} fontSize={12} fill={t.secondary}>“Sakin ve uygun fiyatlı olsun”</SvgText>
  </Svg>;
  return <Svg {...props}>
    {box}
    {([[40, 36], [244, 44], [56, 132], [236, 128]] as const).map(([x, y]) => <G key={`${x}${y}`}>
      <Path d={`M${x} ${y} Q${(x + 140) / 2} ${y > 80 ? 70 : 100} 140 82`} fill="none" stroke={t.primary} strokeWidth={2} strokeDasharray="5 5" opacity={0.7} />
      <Circle cx={x} cy={y} r={9} fill={t.surface} stroke={t.primary} strokeWidth={2.5} />
    </G>)}
    <Path d="M140 46c-13 0-23 10-23 23 0 17 23 39 23 39s23-22 23-39c0-13-10-23-23-23z" fill={t.primary} />
    <Circle cx={140} cy={69} r={8} fill={t.surface} />
    <Rect x={100} y={14} width={80} height={26} rx={13} fill={t.surface} stroke={t.primary} strokeWidth={1.5} />
    <SvgText x={140} y={31} textAnchor="middle" fontSize={12} fontWeight="700" fill={t.accent}>%92 uyum</SvgText>
  </Svg>;
}

/** First-launch walkthrough; skippable and reopened from the header. */
export function HowTo({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const [index, setIndex] = useState(0);
  useEffect(() => { if (visible) setIndex(0); }, [visible]);
  const step = guideSteps[index]!;
  const last = index === guideSteps.length - 1;
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <SafeAreaView style={{ flex: 1, backgroundColor: '#00000077', justifyContent: 'center', padding: 16 }}>
      <View accessibilityViewIsModal style={{ backgroundColor: t.surface, borderRadius: 20, width: '100%', maxWidth: 460, alignSelf: 'center', maxHeight: '92%' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700', letterSpacing: 0.5 }}>{`NASIL KULLANILIR? · ${index + 1}/${guideSteps.length}`}</Text>
            <IconButton label="Rehberi kapat" icon={X} onPress={onClose} />
          </View>
          <View style={{ alignItems: 'center' }}><GuideArt scene={step.art} width={300} /></View>
          <Text accessibilityRole="header" style={{ color: t.text, fontSize: 22, fontWeight: '700', lineHeight: 28 }}>{step.title}</Text>
          <Text style={{ color: t.secondary, fontSize: 15, lineHeight: 23 }}>{step.text}</Text>
          <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 4 }} accessible={false}>
            {guideSteps.map((s, i) => <View key={s.art} style={{ width: i === index ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? t.primary : t.divider }} />)}
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>{index > 0
              ? <Button label="Geri" icon={ChevronLeft} tone="secondary" onPress={() => setIndex(index - 1)} />
              : <Button label="Atla" tone="secondary" onPress={onClose} />}</View>
            <View style={{ flex: 1.4 }}><Button label={last ? 'Başlayalım' : 'İleri'} onPress={() => last ? onClose() : setIndex(index + 1)} /></View>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  </Modal>;
}
