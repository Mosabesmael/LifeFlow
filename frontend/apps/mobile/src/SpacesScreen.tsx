import { useState } from 'react'
import { View } from 'react-native'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { spaceColors, spaceIcons } from '@lifeflow/design-tokens'
import { ApiError } from '@lifeflow/api-client'
import type { Space, SpaceWrite } from '@lifeflow/shared-types'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Screen, Sheet, styles } from './ui'

export function SpacesScreen() {
  const { t } = useTranslation()
  const router = useRouter()
  const client = useQueryClient()
  const [archived, setArchived] = useState(false)
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Space | 'new' | null>(null)
  const spaces = useQuery({ queryKey: ['spaces', archived, page], queryFn: () => api.spaces(archived, page, 20) })
  const choices = useQuery({ queryKey: ['spaces', 'choices'], queryFn: () => api.spaces(false, 1, 100), enabled: !!editing })
  const refresh = () => client.invalidateQueries({ queryKey: ['spaces'] })
  const action = useMutation({ mutationFn: (space: Space) => api.changeSpace(space, space.archivedAt ? 'restore' : 'archive'), onSuccess: refresh })
  return <Screen>
    <Label kind="title">{t('spaces')}</Label>
    <Label kind="muted">{t('spacesDescription')}</Label>
    <View style={styles.wrap}>
      <Button title={t('addSpace')} action={() => setEditing('new')} />
      <Button title={t(archived ? 'showActive' : 'showArchived')} secondary action={() => { setArchived(!archived); setPage(1) }} />
    </View>
    {spaces.isPending && <Busy />}
    <Notice error={spaces.error || action.error} />
    {spaces.data?.items.length === 0 && <Card><Label kind="muted">{t('emptySpaces')}</Label></Card>}
    {spaces.data?.items.map(space => <Card key={space.id}>
      <View style={styles.wrap}><View style={{ backgroundColor: space.color, width: 11, height: 11, borderRadius: 6, marginBlockStart: 5 }} />
        <Label kind="heading">{space.isBuiltIn && space.name === 'Islamic Life' ? t('islamicLife') : space.name}</Label></View>
      <View style={styles.wrap}>
        <Button title={t('viewSpace')} secondary action={() => router.push({ pathname: '/tasks', params: { space: space.id } })} />
        <Button title={t('editSpace')} secondary action={() => setEditing(space)} />
        {!space.isBuiltIn && <Button title={t(space.archivedAt ? 'unarchive' : 'archive')} secondary
          disabled={action.isPending} action={() => action.mutate(space)} />}
      </View>
    </Card>)}
    {spaces.data && (page > 1 || spaces.data.total > spaces.data.pageSize) && <View style={styles.row}>
      <Button title={t('previous')} secondary disabled={page < 2} action={() => setPage(page - 1)} />
      <Label kind="muted">{t('page', { page })}</Label>
      <Button title={t('next')} secondary disabled={page * spaces.data.pageSize >= spaces.data.total} action={() => setPage(page + 1)} />
    </View>}
    {editing && <SpaceSheet space={editing === 'new' ? undefined : editing} choices={choices.data?.items ?? []}
      close={() => setEditing(null)} saved={() => { setEditing(null); void refresh() }} />}
  </Screen>
}

function SpaceSheet({ space, choices, close, saved }: { space?: Space; choices: Space[]; close: () => void; saved: () => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<SpaceWrite>(space ?? { name: '', color: spaceColors[0], icon: 'folder' })
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => api.saveSpace(draft, space?.id), onSuccess: saved,
    onError: error => {
      if (error instanceof ApiError && error.status === 409) void client.invalidateQueries({ queryKey: ['spaces'] })
    }
  })
  return <Sheet title={t(space ? 'editSpace' : 'addSpace')} close={close}>
    <Field autoFocus label={t('spaceName')} value={draft.name} maxLength={80} onChangeText={name => setDraft({ ...draft, name })} />
    <Field label={t('color')} value={draft.color} autoCapitalize="characters" maxLength={7}
      onChangeText={color => setDraft({ ...draft, color })} />
    <Choices label={t('icon')} value={draft.icon ?? 'folder'} choose={icon => setDraft({ ...draft, icon })}
      options={spaceIcons.map(value => ({ value, label: t(value) }))} />
    {!space?.isBuiltIn && <Choices label={t('parentSpace')} value={draft.parentId ?? ''} choose={parentId => setDraft({ ...draft, parentId: parentId || null })}
      options={[{ value: '', label: t('notSet') }, ...choices.filter(option => option.id !== space?.id).map(option => ({
        value: option.id, label: option.isBuiltIn && option.name === 'Islamic Life' ? t('islamicLife') : option.name
      }))]} />}
    <Field label={t('sortOrder')} value={String(draft.sortOrder ?? 0)} keyboardType="number-pad"
      onChangeText={value => setDraft({ ...draft, sortOrder: Number(value) || 0 })} />
    <Notice error={mutation.error} />
    <Button title={t('save')} disabled={!draft.name.trim() || mutation.isPending} action={() => mutation.mutate()} />
  </Sheet>
}
