export type Language = 'en' | 'ar'
export type Theme = 'system' | 'light' | 'dark'
export type TaskStatus = 'todo' | 'inProgress' | 'completed' | 'cancelled'
export type Priority = 'none' | 'low' | 'medium' | 'high' | 'urgent'
export type View = 'all' | 'today' | 'inbox' | 'upcoming' | 'overdue' | 'unscheduled' | 'completed' | 'trash' | 'archived'
export type TaskSort = 'manual' | 'due' | 'priority' | 'recent'

export interface Page<T> { items: T[]; pageNumber: number; pageSize: number; total: number }
export interface TaskWrite {
  title: string
  description?: string | null
  spaceId?: string | null
  parentTaskId?: string | null
  projectId?: string | null
  goalId?: string | null
  status?: TaskStatus
  priority?: Priority
  scheduledDate?: string | null
  startAt?: string | null
  endAt?: string | null
  dueDate?: string | null
  estimatedDuration?: number | null
  actualDuration?: number | null
  sortOrder?: number
  version?: number
}

export interface Task extends Required<TaskWrite> {
  id: string
  createdAt: string
  updatedAt: string
  completedAt: string | null
  deletedAt: string | null
  archivedAt: string | null
}

export interface TaskQuery {
  view?: View
  spaceId?: string
  parentTaskId?: string
  projectId?: string
  goalId?: string
  status?: TaskStatus
  priority?: Priority
  search?: string
  sort?: TaskSort
  page?: number
  pageSize?: number
}

export interface SpaceWrite {
  name: string
  icon?: string
  color?: string
  parentId?: string | null
  sortOrder?: number
  version?: number
}
export interface Space extends Required<SpaceWrite> {
  id: string
  isBuiltIn: boolean
  archivedAt: string | null
}

export interface Profile { id: string; email: string; displayName: string; emailVerified: boolean }
export interface Registration { email: string; password: string; displayName: string; language: Language; timeZone: string }
export interface Session {
  accessToken: string
  refreshToken?: string
  accessExpiresAt: string
  sessionId: string
  userId?: string
  sessionExpiresAt?: string
}
export interface Device {
  id: string
  name: string
  client: 'web' | 'mobile'
  createdAt: string
  lastUsedAt: string
  expiresAt: string
  isCurrent: boolean
}
export interface Preferences {
  language: Language
  timeZone: string
  theme: Theme
  firstDayOfWeek: number
  dateFormat: 'locale' | 'iso'
  timeFormat: 'locale' | '12h' | '24h'
  defaultReminderMinutes: number
  quietStartsAt: string | null
  quietEndsAt: string | null
  notificationsEnabled: boolean
  islamicRemindersEnabled: boolean
  showIslamicOnDashboard: boolean
}
