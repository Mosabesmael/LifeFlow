import { downloadArchive } from '@lifeflow/api-client'

export async function saveArchive(bytes: ArrayBuffer) {
  downloadArchive(bytes)
}
