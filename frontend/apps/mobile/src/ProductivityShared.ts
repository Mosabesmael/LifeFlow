import { useMutation, useQueryClient } from '@tanstack/react-query'
import { productivity } from '@lifeflow/api-client/productivity'
import type { ProductivityText } from '@lifeflow/api-client/productivity'
import { api } from './api'

export const client = productivity(api)
export type ProductivityProps = { label: ProductivityText; language: string; openNew?: boolean }

export function useProductivityAction(onSuccess?: () => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (action: () => Promise<unknown>) => { await action() },
    onSettled: () => cache.invalidateQueries({ queryKey: ['productivity'] }),
    onSuccess
  })
}
