export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return path === 'lifeflow://expo-sharing' || path === '/expo-sharing' ? '/' : path
}
