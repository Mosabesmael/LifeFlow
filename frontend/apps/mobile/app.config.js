module.exports = ({ config }) => {
  if (process.env.EAS_BUILD_PROFILE) {
    const origin = process.env.EXPO_PUBLIC_API_URL
    let url
    try { url = new URL(origin) }
    catch { throw new Error('Set EXPO_PUBLIC_API_URL to the HTTPS API origin for this EAS environment.') }
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
      throw new Error('EXPO_PUBLIC_API_URL must be an HTTPS origin.')
  }
  return config
}
