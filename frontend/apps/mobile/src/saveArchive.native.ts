import { Directory, File, Paths } from 'expo-file-system'
import { randomUUID } from 'expo-crypto'
import { isAvailableAsync, shareAsync } from 'expo-sharing'

export async function saveArchive(bytes: ArrayBuffer) {
  if (!await isAvailableAsync()) throw new Error('File sharing is unavailable.')
  const folder = new Directory(Paths.cache, `lifeflow-export-${randomUUID()}`)
  folder.create()
  try {
    const file = new File(folder, 'LifeFlow-data.zip')
    file.write(new Uint8Array(bytes))
    await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive' })
  } finally { folder.delete() }
}
