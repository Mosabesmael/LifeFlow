import { useState } from 'react'
import { Alert, Image, Platform, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getDocumentAsync } from 'expo-document-picker'
import { File as ExpoFile } from 'expo-file-system'
import { useQuery } from '@tanstack/react-query'
import { dateLabel, growthStatuses, isDate } from '@lifeflow/api-client/productivity'
import type { Goal, GoalWrite, Milestone, MilestoneWrite, ProductivityText, Project, ProjectWrite } from '@lifeflow/api-client/productivity'
import { api } from './api'
import { Busy, Button, Card, Choices, Field, Label, Notice, Sheet, Toggle, styles } from './ui'
import { client, useProductivityAction } from './ProductivityShared'
import type { ProductivityProps } from './ProductivityShared'

const initialProject: ProjectWrite = { title: '', status: 'planned' }
const initialGoal: GoalWrite = { title: '', status: 'planned', progressMode: 'manual', manualProgress: 0 }
const initialMilestone: MilestoneWrite = { title: '', completed: false }

export function ProductivityProjects({ label, language, openNew }: ProductivityProps) {
  const [archived, archive] = useState(false)
  const [editing, edit] = useState<Project | 'new' | undefined>(openNew ? 'new' : undefined)
  const query = useQuery({ queryKey: ['productivity', 'projects', archived], queryFn: () => client.projects(archived) })
  const action = useProductivityAction()
  const router = useRouter()
  return <>
    <View style={styles.wrap}>
      <Button title={label('newProject')} action={() => edit('new')} />
      <Button title={label(archived ? 'current' : 'archived')} secondary action={() => archive(!archived)} />
    </View>
    {query.isPending && <Busy />}
    <Notice error={query.error || action.error} />
    {query.data?.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
    {query.data?.map(project => <Card key={project.id}>
      <Label kind="heading">{project.title}</Label>
      <Label kind="muted">{label(project.status)} · {project.progress}% · {project.completedTasks} / {project.taskCount} {label('tasks')}</Label>
      {!!project.description && <Label>{project.description}</Label>}
      {!!project.targetDate && <Label>{label('targetDate')} · {dateLabel(project.targetDate, language)}</Label>}
      <View style={styles.wrap}>
        <Button title={label('tasks')} secondary action={() => router.push({ pathname: '/tasks', params: { projectId: project.id } })} />
        <Button title={label('notes')} secondary action={() => router.push({ pathname: '/library', params: { projectId: project.id, section: 'notes' } })} />
        <Button title={label('resources')} secondary action={() => router.push({ pathname: '/library', params: { projectId: project.id, section: 'resources' } })} />
        <Button title={label('edit')} secondary action={() => edit(project)} />
        <Button title={label(archived ? 'restore' : 'archive')} secondary disabled={action.isPending}
          action={() => action.mutate(() => client.archiveProject(project, !archived))} />
      </View>
    </Card>)}
    {editing && <ProjectEditor label={label} source={editing === 'new' ? undefined : editing} close={() => edit(undefined)} />}
  </>
}

export function ProductivityGoals({ label, language, openNew }: ProductivityProps) {
  const [archived, archive] = useState(false)
  const [editing, edit] = useState<Goal | 'new' | undefined>(openNew ? 'new' : undefined)
  const goals = useQuery({ queryKey: ['productivity', 'goals', archived], queryFn: () => client.goals(archived) })
  const projects = useQuery({ queryKey: ['productivity', 'projects', false], queryFn: () => client.projects() })
  return <>
    <View style={styles.wrap}>
      <Button title={label('newGoal')} action={() => edit('new')} />
      <Button title={label(archived ? 'current' : 'archived')} secondary action={() => archive(!archived)} />
    </View>
    <Label kind="muted">{label('goalProgressHelp')}</Label>
    {goals.isPending && <Busy />}
    <Notice error={goals.error || projects.error} />
    {goals.data?.length === 0 && <Label kind="muted">{label('noItems')}</Label>}
    {goals.data?.map(goal => <GoalCard key={goal.id} goal={goal} label={label} language={language}
      projects={projects.data?.filter(project => goal.projectIds.includes(project.id)) ?? []} edit={() => edit(goal)} />)}
    {editing && <GoalEditor label={label} source={editing === 'new' ? undefined : editing} close={() => edit(undefined)} />}
  </>
}

function GoalCard({ goal, label, language, projects, edit }: ProductivityProps & { goal: Goal; projects: Project[]; edit: () => void }) {
  const [milestone, setMilestone] = useState<Milestone | 'new'>()
  const [coverError, setCoverError] = useState('')
  const cover = useQuery({ queryKey: ['productivity', 'cover', goal.id], queryFn: () => client.cover(goal.id), enabled: goal.hasCover })
  const action = useProductivityAction()
  const router = useRouter()
  const coverTypes = ['image/jpeg', 'image/png', 'image/webp']
  async function upload() {
    setCoverError('')
    const result = await getDocumentAsync({ type: coverTypes, copyToCacheDirectory: true })
    if (result.canceled) return
    const asset = result.assets[0]
    const type = asset.mimeType ?? ''
    const limit = 2 * 1024 * 1024
    if (!coverTypes.includes(type) || (asset.size ?? 0) > limit) {
      setCoverError(label('invalidCover'))
      return
    }
    let base64: string
    if (Platform.OS === 'web' && asset.file) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(asset.file!)
      })
      base64 = dataUrl.split(',')[1]
    } else {
      base64 = await new ExpoFile(asset.uri).base64()
    }
    if (base64.length > Math.ceil(limit / 3) * 4) {
      setCoverError(label('invalidCover'))
      return
    }
    await client.saveCover(goal.id, { contentType: type, base64 })
  }
  return <Card>
    {cover.data && goal.hasCover && <Image accessible={false} resizeMode="cover" style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 10 }}
      source={{ uri: 'data:' + cover.data.contentType + ';base64,' + cover.data.base64 }} />}
    <Label kind="heading">{goal.title}</Label>
    <Label kind="muted">{label(goal.status)} · {goal.progress}% {goal.category ? '· ' + goal.category : ''}</Label>
    {!!goal.description && <Label>{goal.description}</Label>}
    {!!goal.reflection && <Label>{goal.reflection}</Label>}
    {!!goal.targetDate && <Label>{label('targetDate')} · {dateLabel(goal.targetDate, language)}</Label>}
    <Button title={label('tasks')} secondary action={() => router.push({ pathname: '/tasks', params: { goalId: goal.id } })} />
    {projects.map(project => <Label key={project.id}>{label('projects')} · {project.title}</Label>)}
    <Label kind="heading">{label('milestones')}</Label>
    {goal.milestones.map(item => <View key={item.id}>
      <Toggle label={item.title} value={item.completed} change={completed => {
        if (!action.isPending) action.mutate(() => client.saveMilestone(goal.id, { ...item, completed }, item.id))
      }} />
      <Button title={label('edit')} secondary action={() => setMilestone(item)} />
    </View>)}
    <Notice error={action.error || cover.error} />
    {!!coverError && <Notice>{coverError}</Notice>}
    <View style={styles.wrap}>
      <Button title={label('chooseCover')} secondary disabled={action.isPending} action={() => action.mutate(upload)} />
      {goal.hasCover && <Button title={label('removeCover')} secondary disabled={action.isPending}
        action={() => action.mutate(() => client.removeCover(goal.id))} />}
      <Button title={label('addMilestone')} secondary action={() => setMilestone('new')} />
      <Button title={label('edit')} secondary action={edit} />
      <Button title={label(goal.isArchived ? 'restore' : 'archive')} secondary disabled={action.isPending}
        action={() => action.mutate(() => client.archiveGoal(goal, !goal.isArchived))} />
    </View>
    {milestone && <MilestoneEditor goalId={goal.id} source={milestone === 'new' ? undefined : milestone}
      label={label} close={() => setMilestone(undefined)} />}
  </Card>
}

function ProjectEditor({ source, label, close }: { source?: Project; label: ProductivityText; close: () => void }) {
  const [draft, set] = useState<ProjectWrite>(source ?? initialProject)
  const goals = useQuery({ queryKey: ['productivity', 'goals', false], queryFn: () => client.goals() })
  const action = useProductivityAction(close)
  const badDate = !validDate(draft.startDate) || !validDate(draft.targetDate) ||
    !!draft.startDate && !!draft.targetDate && draft.startDate > draft.targetDate
  return <Sheet title={label(source ? 'edit' : 'newProject')} close={close}>
    <GrowthFields draft={draft} set={set} label={label} />
    <DateField title={label('startDate')} label={label} value={draft.startDate} change={startDate => set({ ...draft, startDate })} />
    <Choices label={label('goal')} value={draft.goalId ?? ''} choose={value => set({ ...draft, goalId: value || null })}
      options={[{ value: '', label: label('none') }, ...(goals.data?.map(goal => ({ value: goal.id, label: goal.title })) ?? [])]} />
    <Notice error={action.error || goals.error} />
    <Button title={label('save')} disabled={action.isPending || !draft.title.trim() || badDate}
      action={() => action.mutate(() => client.saveProject(draft, source?.id))} />
  </Sheet>
}

function GoalEditor({ source, label, close }: { source?: Goal; label: ProductivityText; close: () => void }) {
  const [draft, set] = useState<GoalWrite>(source ?? initialGoal)
  const [progress, setProgress] = useState(String(draft.manualProgress))
  const action = useProductivityAction(close)
  const validProgress = /^\d+$/.test(progress) && Number(progress) <= 100
  return <Sheet title={label(source ? 'edit' : 'newGoal')} close={close}>
    <GrowthFields draft={draft} set={set} label={label} />
    <Field label={label('category')} maxLength={80} value={draft.category ?? ''} onChangeText={category => set({ ...draft, category })} />
    <Field label={label('reflection')} multiline maxLength={4000} value={draft.reflection ?? ''} onChangeText={reflection => set({ ...draft, reflection })} />
    <Choices label={label('progress')} value={draft.progressMode} choose={progressMode => set({ ...draft, progressMode })}
      options={(['manual', 'milestones', 'tasks'] as const).map(value => ({ value, label: label(value) }))} />
    {draft.progressMode === 'manual' && <Field label={label('manual')} keyboardType="number-pad" value={progress} onChangeText={setProgress} />}
    <Notice error={action.error} />
    <Button title={label('save')} disabled={action.isPending || !draft.title.trim() || !validDate(draft.targetDate) ||
      draft.progressMode === 'manual' && !validProgress}
      action={() => action.mutate(() => client.saveGoal({ ...draft, manualProgress: validProgress ? Number(progress) : 0 }, source?.id))} />
  </Sheet>
}

function GrowthFields<T extends ProjectWrite | GoalWrite>({ draft, set, label }: { draft: T; set: (value: T) => void; label: ProductivityText }) {
  const spaces = useQuery({ queryKey: ['spaces', 'productivity'], queryFn: () => api.spaces(false, 1, 100) })
  return <>
    <Field label={label('title')} maxLength={160} value={draft.title} onChangeText={title => set({ ...draft, title })} />
    <Field label={label('description')} multiline maxLength={4000} value={draft.description ?? ''} onChangeText={description => set({ ...draft, description })} />
    <Choices label={label('space')} value={draft.spaceId ?? ''} choose={value => set({ ...draft, spaceId: value || null })}
      options={[{ value: '', label: label('none') }, ...(spaces.data?.items.map(space => ({ value: space.id, label: space.name })) ?? [])]} />
    <Choices label={label('status')} value={draft.status} choose={status => set({ ...draft, status })}
      options={growthStatuses.map(value => ({ value, label: label(value) }))} />
    <DateField title={label('targetDate')} label={label} value={draft.targetDate} change={targetDate => set({ ...draft, targetDate })} />
    <Notice error={spaces.error} />
  </>
}

function MilestoneEditor({ goalId, source, label, close }: { goalId: string; source?: Milestone; label: ProductivityText; close: () => void }) {
  const [draft, set] = useState<MilestoneWrite>(source ?? initialMilestone)
  const action = useProductivityAction(close)
  function remove(item: Milestone) {
    const confirmRemove = () => action.mutate(() => client.deleteMilestone(goalId, item))
    if (Platform.OS === 'web') {
      if (globalThis.confirm(label('removeMilestone'))) confirmRemove()
    } else {
      Alert.alert(label('removeMilestone'), undefined, [{ text: label('cancel'), style: 'cancel' },
        { text: label('remove'), style: 'destructive', onPress: confirmRemove }])
    }
  }
  return <Sheet title={label(source ? 'milestone' : 'addMilestone')} close={close}>
    <Field label={label('title')} maxLength={160} value={draft.title} onChangeText={title => set({ ...draft, title })} />
    <DateField title={label('targetDate')} label={label} value={draft.targetDate} change={targetDate => set({ ...draft, targetDate })} />
    <Toggle label={label('completed')} value={draft.completed} change={completed => set({ ...draft, completed })} />
    <Notice error={action.error} />
    <Button title={label('save')} disabled={action.isPending || !draft.title.trim() || !validDate(draft.targetDate)}
      action={() => action.mutate(() => client.saveMilestone(goalId, draft, source?.id))} />
    {source && <Button title={label('remove')} secondary disabled={action.isPending} action={() => remove(source)} />}
  </Sheet>
}

function DateField({ title, value, change, label }: {
  title: string; value?: string | null; change: (value: string | null) => void; label: ProductivityText
}) {
  return <>
    <Field label={title + ' (YYYY-MM-DD)'} value={value ?? ''} onChangeText={text => change(text || null)} maxLength={10} />
    {!validDate(value) && <Label kind="muted">{label('invalidDate')}</Label>}
  </>
}

function validDate(value?: string | null) {
  return !value || isDate(value)
}
