import type { Page, Task, TaskQuery } from '@lifeflow/shared-types'
import { dateInZone } from './planning'

const priorities = ['none', 'low', 'medium', 'high', 'urgent']

export function paginate<T>(records: T[], page: number, size: number): Page<T> {
  return { items: records.slice((page - 1) * size, page * size), pageNumber: page, pageSize: size, total: records.length }
}

export function offlineTaskPage(tasks: Task[], query: TaskQuery, zone?: string) {
  const now = new Date()
  const today = dateInZone(now, zone)
  const search = query.search?.trim().toLowerCase()
  const matches = tasks.filter(task => {
    if (query.view === 'trash' ? !task.deletedAt : task.deletedAt ||
      (query.view === 'archived' ? !task.archivedAt : task.archivedAt)) return false
    const startDay = task.startAt ? dateInZone(task.startAt, zone) : ''
    switch (query.view) {
      case 'inbox': if (task.spaceId) return false; break
      case 'today': if (task.scheduledDate !== today && task.dueDate !== today && startDay !== today) return false; break
      case 'upcoming': if (![task.scheduledDate, task.dueDate, startDay].some(day => day && day > today)) return false; break
      case 'overdue':
        if (task.status === 'completed' || task.status === 'cancelled') return false
        if (!(task.dueDate && task.dueDate < today) &&
          !((!task.dueDate || task.dueDate === today) && task.endAt && new Date(task.endAt) < now)) return false
        break
      case 'unscheduled': if (task.scheduledDate || task.startAt || task.endAt || task.dueDate) return false; break
      case 'completed': if (task.status !== 'completed') return false; break
    }
    return (!search || task.title.toLowerCase().includes(search) || task.description?.toLowerCase().includes(search)) &&
      (['spaceId', 'parentTaskId', 'projectId', 'goalId', 'status', 'priority'] as const)
        .every(field => !query[field] || task[field] === query[field])
  })
  matches.sort((a, b) => {
    let order: number
    switch (query.sort) {
      case 'recent': order = Date.parse(b.updatedAt) - Date.parse(a.updatedAt); break
      case 'due': order = (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.sortOrder - b.sortOrder; break
      case 'priority': order = priorities.indexOf(b.priority) - priorities.indexOf(a.priority) || a.sortOrder - b.sortOrder; break
      default: order = a.sortOrder - b.sortOrder || Date.parse(b.createdAt) - Date.parse(a.createdAt)
    }
    return order || a.id.localeCompare(b.id)
  })
  return paginate(matches, query.page ?? 1, query.pageSize ?? 30)
}
