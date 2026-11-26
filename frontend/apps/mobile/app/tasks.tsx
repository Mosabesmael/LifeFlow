import { useLocalSearchParams } from 'expo-router'
import { TasksScreen } from '../src/TasksScreen'

export default function Tasks() {
  const { space, projectId, goalId, item, q } = useLocalSearchParams<{ space?: string; projectId?: string; goalId?: string; item?: string; q?: string }>()
  return <TasksScreen key={`${space}-${projectId}-${goalId}`} baseView="all" spaceId={space} projectId={projectId} goalId={goalId} itemId={item} initialSearch={q} />
}
