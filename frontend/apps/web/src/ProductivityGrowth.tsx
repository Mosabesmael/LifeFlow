import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { dateLabel, growthStatuses, productivity } from '@lifeflow/api-client/productivity'
import type { Goal, GoalWrite, GrowthStatus, Milestone, MilestoneWrite, ProductivityText, Project, ProjectWrite } from '@lifeflow/api-client/productivity'
import type { ProductivityProps } from './ProductivityHabits'
import { api } from './api'
import { Dialog, Loading, Message, useSpaceName } from './ui'
import { useProductivityAction } from './ProductivityPage'

const client = productivity(api)
const initialProject: ProjectWrite = { title: '', status: 'planned' }
const initialGoal: GoalWrite = { title: '', status: 'planned', progressMode: 'manual', manualProgress: 0 }
const initialMilestone: MilestoneWrite = { title: '', completed: false }

export function ProductivityProjects({ label, language, openNew }: ProductivityProps) {
  const [archived, archive] = useState(false)
  const [editing, edit] = useState<Project | 'new' | undefined>(openNew ? 'new' : undefined)
  const query = useQuery({ queryKey: ['productivity', 'projects', archived], queryFn: () => client.projects(archived) })
  const action = useProductivityAction()
  return <section className="stack">
    <GrowthHeading title={label('projects')} addLabel={label('newProject')} archived={archived} archive={archive} add={() => edit('new')} label={label} />
    {query.isPending && <Loading />}
    <Message error={query.error || action.error} />
    {query.data?.length === 0 && <p className="panel">{label('noItems')}</p>}
    <div className="productivity-grid">{query.data?.map(project => <article key={project.id} className="panel stack">
      <div className="panel-heading"><h3>{project.title}</h3><span>{label(project.status)}</span></div>
      {project.description && <p>{project.description}</p>}
      {project.targetDate && <p>{label('targetDate')} · {dateLabel(project.targetDate, language)}</p>}
      <p><Progress value={project.progress} label={label} />{project.completedTasks} / {project.taskCount} {label('tasks')}</p>
      <div className="productivity-actions">
        <Link className="secondary" to={'/tasks?projectId=' + project.id}>{label('tasks')}</Link>
        <Link className="secondary" to={'/library?section=notes&projectId=' + project.id}>{label('notes')}</Link>
        <Link className="secondary" to={'/library?section=resources&projectId=' + project.id}>{label('resources')}</Link>
      </div>
      <div className="productivity-actions">
        <button type="button" className="secondary" onClick={() => edit(project)}>{label('edit')}</button>
        <button type="button" className="secondary" disabled={action.isPending} onClick={() =>
          action.mutate(() => client.archiveProject(project, !archived))}>{label(archived ? 'restore' : 'archive')}</button>
      </div>
    </article>)}</div>
    {editing && <ProjectEditor source={editing === 'new' ? undefined : editing} label={label} close={() => edit(undefined)} />}
  </section>
}

export function ProductivityGoals({ label, language, openNew }: ProductivityProps) {
  const [archived, archive] = useState(false)
  const [editing, edit] = useState<Goal | 'new' | undefined>(openNew ? 'new' : undefined)
  const query = useQuery({ queryKey: ['productivity', 'goals', archived], queryFn: () => client.goals(archived) })
  const linkedProjects = useQuery({ queryKey: ['productivity', 'projects', false], queryFn: () => client.projects() })
  return <section className="stack">
    <GrowthHeading title={label('goals')} addLabel={label('newGoal')} archived={archived} archive={archive} add={() => edit('new')} label={label} />
    <p className="productivity-status">{label('goalProgressHelp')}</p>
    {query.isPending && <Loading />}
    <Message error={query.error || linkedProjects.error} />
    {query.data?.length === 0 && <p className="panel">{label('noItems')}</p>}
    <div className="productivity-grid">{query.data?.map(goal => <GoalCard key={goal.id} goal={goal}
      language={language} label={label} projects={linkedProjects.data?.filter(project => goal.projectIds.includes(project.id)) ?? []}
      edit={() => edit(goal)} />)}</div>
    {editing && <GoalEditor source={editing === 'new' ? undefined : editing} label={label} close={() => edit(undefined)} />}
  </section>
}

function GrowthHeading({ title, addLabel, archived, archive, add, label }: {
  title: string; addLabel: string; archived: boolean; archive: (value: boolean) => void; add: () => void; label: ProductivityText
}) {
  return <div className="panel-heading"><h2>{title}</h2><div className="productivity-actions">
    <button type="button" className="secondary" aria-pressed={archived} onClick={() => archive(!archived)}>{label(archived ? 'current' : 'archived')}</button>
    <button type="button" className="primary" onClick={add}>{addLabel}</button>
  </div></div>
}

function Progress({ value, label }: { value: number; label: ProductivityText }) {
  return <><progress className="productivity-progress" value={value} max="100" aria-label={label('progress')} />{value}%</>
}

function GoalCard({ goal, edit, label, language, projects }: ProductivityProps & { goal: Goal; edit: () => void; projects: Project[] }) {
  const [milestone, inspect] = useState<Milestone | 'new'>()
  const [coverError, setCoverError] = useState('')
  const cover = useQuery({ queryKey: ['productivity', 'cover', goal.id], queryFn: () => client.cover(goal.id), enabled: goal.hasCover })
  const action = useProductivityAction()
  return <article className="panel stack">
    {cover.data && goal.hasCover && <img className="productivity-cover" src={'data:' + cover.data.contentType + ';base64,' + cover.data.base64}
      alt="" loading="lazy" />}
    <div className="panel-heading"><h3>{goal.title}</h3><span>{label(goal.status)}</span></div>
    {goal.category && <p className="productivity-status">{goal.category}</p>}
    {goal.description && <p>{goal.description}</p>}
    {goal.reflection && <p>{goal.reflection}</p>}
    {goal.targetDate && <p>{label('targetDate')} · {dateLabel(goal.targetDate, language)}</p>}
    <p><Progress value={goal.progress} label={label} /></p>
    <Link className="secondary" to={'/tasks?goalId=' + goal.id}>{label('tasks')}</Link>
    {projects.map(project => <p key={project.id}>{label('projects')} · {project.title}</p>)}
    <h4>{label('milestones')}</h4>
    <ul className="productivity-history">{goal.milestones.map(item => <li key={item.id}>
      <label className="productivity-actions"><input type="checkbox" checked={item.completed} disabled={action.isPending}
        onChange={event => {
          const completed = event.target.checked
          action.mutate(() => client.saveMilestone(goal.id, { ...item, completed }, item.id))
        }} />{item.title}</label>
      <button type="button" className="secondary" onClick={() => inspect(item)}>{label('edit')}</button>
    </li>)}</ul>
    <Message error={action.error || cover.error} />
    {coverError && <p role="alert">{coverError}</p>}
    <label>{label('chooseCover')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={action.isPending}
      onChange={event => {
        const input = event.currentTarget
        const file = input.files?.[0]
        input.value = ''
        setCoverError('')
        if (!file) return
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
          setCoverError(label('invalidCover'))
          return
        }
        action.mutate(async () => {
          const content = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(file)
          })
          await client.saveCover(goal.id, { contentType: file.type, base64: content.split(',')[1] })
        })
      }} /></label>
    <div className="productivity-actions">
      <button type="button" className="secondary" onClick={() => inspect('new')}>{label('addMilestone')}</button>
      <button type="button" className="secondary" onClick={edit}>{label('edit')}</button>
      {goal.hasCover && <button type="button" className="secondary" disabled={action.isPending}
        onClick={() => action.mutate(() => client.removeCover(goal.id))}>{label('removeCover')}</button>}
      <button type="button" className="secondary" disabled={action.isPending} onClick={() =>
        action.mutate(() => client.archiveGoal(goal, !goal.isArchived))}>{label(goal.isArchived ? 'restore' : 'archive')}</button>
    </div>
    {milestone && <MilestoneEditor source={milestone === 'new' ? undefined : milestone} goal={goal.id}
      label={label} close={() => inspect(undefined)} />}
  </article>
}

function ProjectEditor({ source, label, close }: { source?: Project; label: ProductivityText; close: () => void }) {
  const [draft, set] = useState<ProjectWrite>(source ?? initialProject)
  const goals = useQuery({ queryKey: ['productivity', 'goals', false], queryFn: () => client.goals() })
  const action = useProductivityAction(close)
  return <Dialog title={label(source ? 'edit' : 'newProject')} close={close}>
    <form className="stack" onSubmit={event => { event.preventDefault(); action.mutate(() => client.saveProject(draft, source?.id)) }}>
      <GrowthFields draft={draft} set={set} label={label} />
      <label>{label('startDate')}<input type="date" value={draft.startDate ?? ''} max={draft.targetDate ?? undefined}
        onChange={event => set({ ...draft, startDate: event.target.value || null })} /></label>
      <label>{label('goal')}<select value={draft.goalId ?? ''} onChange={event => set({ ...draft, goalId: event.target.value || null })}>
        <option value="">{label('none')}</option>
        {draft.goalId && !goals.data?.some(goal => goal.id === draft.goalId) &&
          <option value={draft.goalId}>{label('archived')}</option>}
        {goals.data?.map(goal => <option value={goal.id} key={goal.id}>{goal.title}</option>)}
      </select></label>
      <Message error={goals.error || action.error} />
      <button type="submit" className="primary" disabled={action.isPending}>{label('save')}</button>
    </form>
  </Dialog>
}

function GoalEditor({ source, label, close }: { source?: Goal; label: ProductivityText; close: () => void }) {
  const [draft, set] = useState<GoalWrite>(source ?? initialGoal)
  const action = useProductivityAction(close)
  return <Dialog title={label(source ? 'edit' : 'newGoal')} close={close}>
    <form className="stack" onSubmit={event => { event.preventDefault(); action.mutate(() => client.saveGoal(draft, source?.id)) }}>
      <GrowthFields draft={draft} set={set} label={label} />
      <label>{label('category')}<input value={draft.category ?? ''} maxLength={80} onChange={event => set({ ...draft, category: event.target.value })} /></label>
      <label>{label('reflection')}<textarea value={draft.reflection ?? ''} maxLength={4000}
        onChange={event => set({ ...draft, reflection: event.target.value })} /></label>
      <label>{label('progress')}<select value={draft.progressMode} onChange={event => set({ ...draft, progressMode: event.target.value as GoalWrite['progressMode'] })}>
        {(['manual', 'milestones', 'tasks'] as const).map(value => <option key={value} value={value}>{label(value)}</option>)}
      </select></label>
      {draft.progressMode === 'manual' && <label>{label('manual')}<input type="number" min="0" max="100" value={draft.manualProgress}
        onChange={event => set({ ...draft, manualProgress: Number(event.target.value) })} /></label>}
      <Message error={action.error} />
      <button type="submit" className="primary" disabled={action.isPending}>{label('save')}</button>
    </form>
  </Dialog>
}

function GrowthFields<T extends ProjectWrite | GoalWrite>({ draft, set, label }: { draft: T; set: (value: T) => void; label: ProductivityText }) {
  const spaceName = useSpaceName()
  const spaces = useQuery({ queryKey: ['spaces', 'productivity'], queryFn: () => api.spaces(false, 1, 100) })
  return <>
    <label>{label('title')}<input autoFocus value={draft.title} required maxLength={160}
      onChange={event => set({ ...draft, title: event.target.value })} /></label>
    <label>{label('description')}<textarea value={draft.description ?? ''} maxLength={4000}
      onChange={event => set({ ...draft, description: event.target.value })} /></label>
    <label>{label('space')}<select value={draft.spaceId ?? ''} onChange={event => set({ ...draft, spaceId: event.target.value || null })}>
      <option value="">{label('none')}</option>
      {draft.spaceId && !spaces.data?.items.some(space => space.id === draft.spaceId) &&
        <option value={draft.spaceId}>{label('archived')}</option>}
      {spaces.data?.items.map(space => <option key={space.id} value={space.id}>{spaceName(space)}</option>)}
    </select></label>
    <div className="productivity-inline">
      <label>{label('status')}<select value={draft.status} onChange={event => set({ ...draft, status: event.target.value as GrowthStatus })}>
        {growthStatuses.map(status => <option value={status} key={status}>{label(status)}</option>)}
      </select></label>
      <label>{label('targetDate')}<input type="date" value={draft.targetDate ?? ''}
        onChange={event => set({ ...draft, targetDate: event.target.value || null })} /></label>
    </div>
    <Message error={spaces.error} />
  </>
}

function MilestoneEditor({ source, goal, label, close }: { source?: Milestone; goal: string; label: ProductivityText; close: () => void }) {
  const [draft, set] = useState<MilestoneWrite>(source ?? initialMilestone)
  const action = useProductivityAction(close)
  return <Dialog title={label(source ? 'milestone' : 'addMilestone')} close={close}>
    <form className="stack" onSubmit={event => { event.preventDefault(); action.mutate(() => client.saveMilestone(goal, draft, source?.id)) }}>
      <label>{label('title')}<input autoFocus required maxLength={160} value={draft.title} onChange={event => set({ ...draft, title: event.target.value })} /></label>
      <label>{label('targetDate')}<input type="date" value={draft.targetDate ?? ''} onChange={event => set({ ...draft, targetDate: event.target.value || null })} /></label>
      <label className="productivity-actions"><input type="checkbox" checked={draft.completed}
        onChange={event => set({ ...draft, completed: event.target.checked })} />{label('completed')}</label>
      <Message error={action.error} />
      <div className="productivity-actions">
        <button type="submit" className="primary" disabled={action.isPending}>{label('save')}</button>
        {source && <button type="button" className="secondary danger" disabled={action.isPending} onClick={() => {
          if (window.confirm(label('removeMilestone'))) action.mutate(() => client.deleteMilestone(goal, source))
        }}>{label('remove')}</button>}
      </div>
    </form>
  </Dialog>
}
