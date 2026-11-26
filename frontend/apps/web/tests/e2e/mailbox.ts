import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export async function findVerificationLink(email: string) {
  const folder = process.env.LIFEFLOW_E2E_MAIL || resolve('../../../backend/src/LifeFlow.API/.lifeflow-mail')
  for (const name of await readdir(folder)) {
    if (!name.endsWith('.txt')) continue
    const text = await readFile(resolve(folder, name), 'utf8')
    if (text.startsWith(`To: ${email}\n`)) {
      const link = text.split(/\r?\n/).find(line => line.includes('/verify-email?'))
      if (link) return link
    }
  }
  throw new Error('The development verification email did not reach the mailbox.')
}
