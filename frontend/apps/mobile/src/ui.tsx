import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors } from '@lifeflow/design-tokens'
import { errorKey } from '@lifeflow/localization'

export const SessionExit = createContext(() => {})

export const Palette = createContext({ bg: String(colors.background), paper: '#fff', ink: String(colors.dark),
  muted: String(colors.muted), primary: String(colors.primary), button: '#fff', border: String(colors.border), danger: String(colors.danger) })
export const darkPalette = { bg: '#141c19', paper: '#1c2924', ink: '#edf3ea', muted: '#b2c1b8',
  primary: '#a2c9b4', button: '#172a22', border: '#37493e', danger: '#f6aaa1' }
export const lightPalette = { bg: String(colors.background), paper: '#fff', ink: String(colors.dark),
  muted: String(colors.muted), primary: String(colors.primary), button: '#fff', border: String(colors.border), danger: String(colors.danger) }

export function useDirection() {
  const { i18n } = useTranslation()
  return i18n.language.startsWith('ar') ? 'rtl' : 'ltr'
}

export function Label({ children, kind = 'normal' }: { children: ReactNode; kind?: 'normal' | 'title' | 'muted' | 'heading' }) {
  const palette = useContext(Palette)
  const direction = useDirection()
  return <Text accessibilityRole={kind === 'title' || kind === 'heading' ? 'header' : undefined}
    style={[styles[kind], { color: kind === 'muted' ? palette.muted : palette.ink, writingDirection: direction }]}>{children}</Text>
}

export function Button({ title, action, secondary, disabled, label, selected }: {
  title: string; action: () => void; secondary?: boolean; disabled?: boolean; label?: string; selected?: boolean
}) {
  const p = useContext(Palette)
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, selected }} disabled={disabled} onPress={action}
    style={({ pressed }) => [styles.button, { backgroundColor: secondary ? p.paper : p.primary,
      borderColor: secondary ? p.border : p.primary, opacity: disabled ? .55 : pressed ? .8 : 1 }]}>
    <Text style={{ fontSize: 15, fontWeight: '600', color: secondary ? p.ink : p.button }}>{title}</Text>
  </Pressable>
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const p = useContext(Palette)
  const direction = useDirection()
  return <View style={styles.field}>
    <Label>{label}</Label>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={p.muted}
      style={[styles.input, { borderColor: p.border, backgroundColor: p.paper, color: p.ink,
        textAlign: props.keyboardType === 'email-address' ? 'left' : direction === 'rtl' ? 'right' : 'left' }]} />
  </View>
}

export function Notice({ error, children }: { error?: unknown; children?: ReactNode }) {
  const { t } = useTranslation()
  const p = useContext(Palette)
  if (!error && !children) return null
  return <Text accessibilityLiveRegion="polite" style={{ color: error ? p.danger : p.primary, fontSize: 15 }}>
    {error ? t(errorKey(error)) : children}
  </Text>
}

export function Busy() {
  const { t } = useTranslation()
  const palette = useContext(Palette)
  return <ActivityIndicator accessibilityLabel={t('loading')} color={palette.primary} style={{ marginBlock: 14 }} />
}

export function Screen({ children }: { children: ReactNode }) {
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>{children}</ScrollView>
}

export function Card({ children }: { children: ReactNode }) {
  const p = useContext(Palette)
  return <View style={[styles.card, { backgroundColor: p.paper, borderColor: p.border }]}>{children}</View>
}

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const p = useContext(Palette)
  const { t } = useTranslation()
  const direction = useDirection()
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <View style={{ flex: 1, direction, backgroundColor: p.bg }}>
      <Screen><View style={styles.row}><Label kind="heading">{title}</Label><Button title={t('close')} action={close} secondary /></View>
        {children}</Screen>
    </View>
  </Modal>
}

export function Choices<T extends string>({ label, options, value, choose }: {
  label: string; options: { value: T; label: string }[]; value: T; choose: (value: T) => void
}) {
  const p = useContext(Palette)
  return <View style={styles.field}><Label>{label}</Label><View style={styles.wrap}>
    {options.map(option => <Pressable key={option.value} role="radio" accessibilityState={{ checked: option.value === value }}
      onPress={() => choose(option.value)} style={[styles.choice, {
        backgroundColor: option.value === value ? p.primary : p.paper, borderColor: p.border
      }]}>
      <Text style={{ color: option.value === value ? p.button : p.ink }}>{option.label}</Text>
    </Pressable>)}
  </View></View>
}

export function Toggle({ label, value, change }: { label: string; value: boolean; change: (value: boolean) => void }) {
  return <View style={styles.row}><View style={{ flex: 1 }}><Label>{label}</Label></View>
    <Switch accessibilityLabel={label} value={value} onValueChange={change} /></View>
}

export const styles = StyleSheet.create({
  title: { fontSize: 31, fontWeight: '700' },
  heading: { fontSize: 19, fontWeight: '600' },
  normal: { fontSize: 16, fontWeight: '500' },
  muted: { fontSize: 14 },
  screen: { gap: 14, padding: 18, paddingBottom: 36 },
  card: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 10 },
  field: { gap: 6 },
  input: { borderWidth: 1, borderRadius: 10, minHeight: 46, fontSize: 16, paddingHorizontal: 11, paddingVertical: 8 },
  button: { borderWidth: 1, borderRadius: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8,
    alignItems: 'center', justifyContent: 'center' },
  choice: { borderWidth: 1, borderRadius: 9, minHeight: 40, paddingHorizontal: 11, justifyContent: 'center' },
  row: { alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }
})
