import type { ApiClient } from './index'

export type Day = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'
export type HabitFrequency = 'daily' | 'weekly' | 'custom'
export type HabitMeasure = 'yesNo' | 'count' | 'duration'
export type HabitWrite = { title: string; spaceId?: string | null; isReligious: boolean; frequency: HabitFrequency;
  weekdays: Day[]; measure: HabitMeasure; target: number; reminderTime?: string | null; version?: number }
export type Habit = HabitWrite & { id: string; isPaused: boolean; isArchived: boolean; createdOn: string; version: number }
export type HabitDay = { date: string; isScheduled: boolean; isRest: boolean; value: number | null; target: number | null;
  completed: boolean; measure: HabitMeasure | null }
export type HabitHistory = { from: string; to: string; expected: number; completed: number; restDays: number; days: HabitDay[] }

export type FocusKind = 'focus' | 'stopwatch' | 'shortBreak' | 'longBreak'
export type FocusAction = 'pause' | 'resume' | 'stop'
export type FocusSession = { id: string; taskId?: string | null; spaceId?: string | null; kind: FocusKind;
  status: 'running' | 'paused' | 'completed' | 'interrupted'; durationSeconds: number | null;
  elapsedMilliseconds: number; startedAt: string; endedAt: string | null; version: number }
export type FocusBoard = { active: FocusSession | null; history: FocusSession[]; completedSinceLongBreak: number; receivedAt: number }

export type GrowthStatus = 'planned' | 'active' | 'completed' | 'onHold'
export type GoalProgressMode = 'manual' | 'milestones' | 'tasks'
type GrowthWrite = { title: string; description?: string | null; spaceId?: string | null; targetDate?: string | null;
  status: GrowthStatus; version?: number }
export type ProjectWrite = GrowthWrite & { goalId?: string | null; startDate?: string | null }
export type Project = ProjectWrite & { id: string; progress: number; taskCount: number; completedTasks: number; isArchived: boolean; version: number }
export type GoalWrite = GrowthWrite & { category?: string | null; reflection?: string | null; progressMode: GoalProgressMode; manualProgress: number }
export type MilestoneWrite = { title: string; targetDate?: string | null; completed: boolean; version?: number }
export type Milestone = MilestoneWrite & { id: string; version: number }
export type Goal = GoalWrite & { id: string; progress: number; hasCover: boolean; milestones: Milestone[];
  projectIds: string[]; isArchived: boolean; version: number }
export type GoalCover = { contentType: string; base64: string }

export type ReviewPeriod = 'daily' | 'weekly'
export type ReviewWrite = { accomplishments?: string | null; learned?: string | null; improvements?: string | null;
  priorities?: string | null; version?: number | null }
export type Review = ReviewWrite & { period: ReviewPeriod; from: string; to: string; completedGoals: number;
  unfinishedTasks: number; focusMilliseconds: number }
export type Analytics = { from: string; to: string; completedTasks: number; pendingTasks: number; overdueTasks: number;
  scheduledTasks: number; completionRate: number; focusMilliseconds: number;
  activity: { date: string; completedTasks: number; focusMilliseconds: number; completedHabits: number }[];
  spaces: { spaceId: string | null; spaceName: string | null; focusMilliseconds: number }[]; goals: Goal[] }
export type MotivationMessage = { id: string; category: string; en: string; ar: string; favorite: boolean }

const route = '/productivity'
function dates(from?: string, to?: string) {
  const query = new URLSearchParams()
  if (from) query.set('from', from)
  if (to) query.set('to', to)
  return query.size ? '?' + query : ''
}

export function productivity(client: ApiClient) {
  const get = <T>(path: string) => client.request<T>(`${route}${path}`)
  const write = <T>(path: string, method: 'POST' | 'PUT', body: unknown) => client.request<T>(`${route}${path}`, { method, body })
  const remove = (path: string) => client.request<void>(`${route}${path}`, { method: 'DELETE' })
  return {
    habits: (archived = false) => get<{ today: string; items: Habit[] }>('/habits?archived=' + archived),
    saveHabit: (input: HabitWrite, id?: string) => write<Habit>(id ? '/habits/' + id : '/habits', id ? 'PUT' : 'POST', input),
    habitState: (habit: Habit, isPaused: boolean, isArchived: boolean) =>
      write<Habit>('/habits/' + habit.id + '/state', 'PUT', { isPaused, isArchived, version: habit.version }),
    history: (id: string, from?: string, to?: string) => get<HabitHistory>('/habits/' + id + '/history' + dates(from, to)),
    logHabit: (id: string, day: string, value: number | null, isRest: boolean) =>
      write<HabitDay>('/habits/' + id + '/logs/' + day, 'PUT', { value, isRest }),
    clearLog: (id: string, day: string) => remove('/habits/' + id + '/logs/' + day),
    focus: async () => ({ ...await get<Omit<FocusBoard, 'receivedAt'>>('/focus'), receivedAt: Date.now() }),
    startFocus: (kind: FocusKind, durationSeconds: number | null, taskId?: string) =>
      write<FocusSession>('/focus', 'POST', { kind, durationSeconds, taskId }),
    changeFocus: (session: FocusSession, action: FocusAction) =>
      write<FocusSession>('/focus/' + session.id, 'PUT', { action, version: session.version }),
    projects: (archived = false) => get<Project[]>('/projects?archived=' + archived),
    saveProject: (input: ProjectWrite, id?: string) => write<Project>(id ? '/projects/' + id : '/projects', id ? 'PUT' : 'POST', input),
    archiveProject: (project: Project, archived: boolean) =>
      write<Project>('/projects/' + project.id + '/archive', 'PUT', { archived, version: project.version }),
    goals: (archived = false) => get<Goal[]>('/goals?archived=' + archived),
    saveGoal: (input: GoalWrite, id?: string) => write<Goal>(id ? '/goals/' + id : '/goals', id ? 'PUT' : 'POST', input),
    archiveGoal: (goal: Goal, archived: boolean) => write<Goal>('/goals/' + goal.id + '/archive', 'PUT', { archived, version: goal.version }),
    saveMilestone: (goalId: string, input: MilestoneWrite, id?: string) =>
      write<Milestone>('/goals/' + goalId + '/milestones' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', input),
    deleteMilestone: (goalId: string, milestone: Milestone) =>
      remove('/goals/' + goalId + '/milestones/' + milestone.id + '?version=' + milestone.version),
    cover: (id: string) => get<GoalCover>('/goals/' + id + '/cover'),
    saveCover: (id: string, input: GoalCover) => write<void>('/goals/' + id + '/cover', 'PUT', input),
    removeCover: (id: string) => remove('/goals/' + id + '/cover'),
    analytics: (from?: string, to?: string) => get<Analytics>('/analytics' + dates(from, to)),
    review: (period: ReviewPeriod, date?: string) => get<Review>('/reviews/' + period + (date ? '?date=' + date : '')),
    saveReview: (period: ReviewPeriod, date: string, input: ReviewWrite) => write<Review>('/reviews/' + period + '/' + date, 'PUT', input),
    motivation: () => get<{ today: MotivationMessage; favorites: MotivationMessage[] }>('/motivation'),
    favorite: (id: string, favorite: boolean) => write<MotivationMessage>('/motivation/' + id + '/favorite', 'PUT', { favorite })
  }
}

export function timerSeconds(session: FocusSession, receivedAt: number, now: number) {
  const elapsed = session.elapsedMilliseconds + (session.status === 'running' ? Math.max(0, now - receivedAt) : 0)
  return session.durationSeconds === null
    ? Math.floor(elapsed / 1000)
    : Math.max(0, Math.ceil((session.durationSeconds * 1000 - elapsed) / 1000))
}

export function timerText(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return (hours ? hours + ':' : '') + String(minutes).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
}

export const weekdays: Day[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
export const growthStatuses: GrowthStatus[] = ['planned', 'active', 'completed', 'onHold']
export const focusKinds: FocusKind[] = ['focus', 'stopwatch', 'shortBreak', 'longBreak']
export const initialFocusMinutes: Record<FocusKind, string> = { focus: '25', stopwatch: '0', shortBreak: '5', longBreak: '15' }

export function shiftDate(date: string, days: number) {
  const value = new Date(date + 'T00:00:00Z')
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

const copy = {
  productivity: ['Productivity', 'الإنتاجية'],
  habits: ['Habits', 'العادات'],
  focus: ['Focus', 'التركيز'],
  projects: ['Projects', 'المشروعات'],
  goals: ['Goals & vision board', 'الأهداف ولوحة الرؤية'],
  analytics: ['Analytics', 'الإحصاءات'],
  reviews: ['Reviews', 'المراجعات'],
  motivation: ['Daily motivation', 'رسالة اليوم'],
  newHabit: ['New habit', 'عادة جديدة'],
  newProject: ['New project', 'مشروع جديد'],
  newGoal: ['New goal', 'هدف جديد'],
  archived: ['Archived', 'الأرشيف'],
  current: ['Current', 'الحالي'],
  title: ['Title', 'العنوان'],
  description: ['Description', 'الوصف'],
  reflection: ['Personal reflection', 'تأمل شخصي'],
  category: ['Category', 'الفئة'],
  space: ['Life Space', 'مساحة الحياة'],
  none: ['None', 'بدون'],
  daily: ['Daily', 'يومي'],
  weekly: ['Weekly', 'أسبوعي'],
  custom: ['Custom weekdays', 'أيام مخصصة'],
  yesNo: ['Yes or no', 'نعم أو لا'],
  count: ['Count', 'عدد المرات'],
  duration: ['Duration in minutes', 'المدة بالدقائق'],
  target: ['Target', 'القيمة المستهدفة'],
  weekdays: ['Weekdays', 'أيام الأسبوع'],
  frequency: ['Schedule', 'الجدول'],
  measure: ['Measure', 'نوع القياس'],
  worship: ['Religious practice', 'عبادة'],
  reminder: ['Reminder time', 'وقت التذكير'],
  paused: ['Paused', 'متوقفة مؤقتًا'],
  running: ['Running', 'قيد التشغيل'],
  pause: ['Pause', 'إيقاف مؤقت'],
  resume: ['Resume', 'استئناف'],
  stop: ['Stop', 'إنهاء'],
  start: ['Start', 'ابدأ'],
  archive: ['Archive', 'أرشفة'],
  restore: ['Restore', 'استعادة'],
  edit: ['Edit', 'تعديل'],
  cancel: ['Cancel', 'إلغاء'],
  save: ['Save', 'حفظ'],
  clear: ['Clear entry', 'مسح التسجيل'],
  rest: ['Rest day', 'يوم راحة'],
  amount: ['Amount', 'القيمة'],
  missed: ['Incomplete', 'غير مكتملة'],
  completed: ['Completed', 'مكتمل'],
  expected: ['Scheduled days', 'الأيام المجدولة'],
  habitHistory: ['Habit history', 'سجل العادة'],
  day: ['Date', 'التاريخ'],
  from: ['From', 'من'],
  to: ['To', 'إلى'],
  planned: ['Planned', 'مخطط له'],
  active: ['Active', 'نشط'],
  onHold: ['On hold', 'مؤجل'],
  status: ['Status', 'الحالة'],
  progress: ['Progress', 'التقدم'],
  manual: ['Manual progress', 'التقدم اليدوي'],
  milestones: ['Milestones', 'المراحل'],
  tasks: ['Tasks', 'المهام'],
  goal: ['Linked goal', 'الهدف المرتبط'],
  milestone: ['Milestone', 'مرحلة'],
  addMilestone: ['Add milestone', 'أضف مرحلة'],
  remove: ['Remove', 'إزالة'],
  removeMilestone: ['Remove this milestone?', 'هل تريد إزالة هذه المرحلة؟'],
  targetDate: ['Target date', 'التاريخ المستهدف'],
  startDate: ['Start date', 'تاريخ البداية'],
  chooseCover: ['Upload cover', 'رفع صورة الغلاف'],
  removeCover: ['Remove cover', 'إزالة الغلاف'],
  invalidCover: ['Choose a JPEG, PNG, or WebP image up to 2 MB.', 'اختر صورة JPEG أو PNG أو WebP لا تتجاوز ٢ ميغابايت.'],
  notes: ['Project notes', 'ملاحظات المشروع'],
  resources: ['Project resources', 'موارد المشروع'],
  timer: ['Timer', 'المؤقت'],
  stopwatch: ['Stopwatch', 'ساعة الإيقاف'],
  shortBreak: ['Short break', 'استراحة قصيرة'],
  longBreak: ['Long break', 'استراحة طويلة'],
  interrupted: ['Interrupted', 'متوقفة'],
  minutes: ['Minutes', 'دقائق'],
  longAfter: ['Focus sessions before long break', 'جلسات التركيز قبل الاستراحة الطويلة'],
  nextBreak: ['Suggested break', 'الاستراحة المقترحة'],
  linkedTask: ['Linked task', 'المهمة المرتبطة'],
  focusHistory: ['Focus history', 'سجل التركيز'],
  focusTime: ['Focus time', 'وقت التركيز'],
  noItems: ['Nothing here yet.', 'لا توجد عناصر هنا بعد.'],
  weeklyActivity: ['Last 7 days', 'آخر ٧ أيام'],
  monthlyActivity: ['Last 30 days', 'آخر ٣٠ يوم'],
  pending: ['Pending tasks', 'المهام المعلقة'],
  overdue: ['Overdue tasks', 'المهام المتأخرة'],
  rate: ['Scheduled task completion', 'إنجاز المهام المجدولة'],
  activity: ['Daily activity', 'النشاط اليومي'],
  focusBySpace: ['Focus time by space', 'وقت التركيز حسب المساحة'],
  noSpace: ['Unassigned', 'بدون مساحة'],
  insightsHelp: ['Pending and overdue counts use tasks dated in this range. Focus time is counted on the day a session ends.', 'يعتمد عدد المهام المعلقة والمتأخرة على المهام المؤرخة خلال هذه الفترة. يُحتسب وقت التركيز في يوم انتهاء الجلسة.'],
  accomplishments: ['What did I accomplish?', 'ماذا أنجزت؟'],
  learned: ['What did I learn?', 'ماذا تعلمت؟'],
  improvements: ['What can I improve?', 'ما الذي يمكنني تحسينه؟'],
  priorities: ['What matters tomorrow?', 'ما الأهم غدًا؟'],
  weeklyAccomplishments: ['What goals did I complete?', 'ما الأهداف التي أنجزتها؟'],
  weeklyLearned: ['Personal reflections', 'تأملات شخصية'],
  weeklyImprovements: ['What remains unfinished?', 'ما الذي لم يكتمل؟'],
  weeklyPriorities: ['Next week’s priorities', 'أولويات الأسبوع القادم'],
  completedGoals: ['Completed goals', 'الأهداف المكتملة'],
  unfinishedTasks: ['Unfinished dated tasks', 'المهام المؤرخة غير المكتملة'],
  favorites: ['Favorites', 'المفضلة'],
  addFavorite: ['Add to favorites', 'أضف للمفضلة'],
  removeFavorite: ['Remove from favorites', 'أزل من المفضلة'],
  saved: ['Saved', 'تم الحفظ'],
  invalidDate: ['Enter a date in YYYY-MM-DD format.', 'اكتب التاريخ بصيغة سنة-شهر-يوم.'],
  invalidTime: ['Enter a time in HH:MM format.', 'اكتب الوقت بصيغة ساعة:دقيقة.'],
  optional: ['Optional', 'اختياري'],
  previous: ['Previous', 'السابق'],
  next: ['Next', 'التالي'],
  noOccurrence: ['No scheduled occurrence', 'لا يوجد موعد مجدول'],
  goalProgressHelp: ['Milestone progress counts completed milestones. Task progress includes directly linked tasks and tasks in linked active projects.', 'يعتمد تقدم المراحل على عدد المراحل المكتملة. يشمل تقدم المهام المهام المرتبطة مباشرة والمهام في المشروعات النشطة المرتبطة.']
} as const

export type ProductivityText = (key: keyof typeof copy) => string

export function productivityText(language: string): ProductivityText {
  return key => copy[key][language.startsWith('ar') ? 1 : 0]
}

export function dayLabel(day: number, language: string, style: 'short' | 'long' = 'short') {
  return new Intl.DateTimeFormat(language, { weekday: style, timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + day)))
}

export function dateLabel(date: string, language: string, format: 'short' | 'medium' | 'long' = 'medium') {
  return new Intl.DateTimeFormat(language, { dateStyle: format, timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'))
}

export function localDateString(zone?: string) {
  const parts = new Intl.DateTimeFormat('en', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone }).formatToParts(new Date())
  const part = (name: string) => parts.find(item => item.type === name)?.value
  return [part('year'), part('month'), part('day')].join('-')
}

export function isDate(value: string) {
  const parsed = new Date(value + 'T00:00:00Z')
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function isTime(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
}
