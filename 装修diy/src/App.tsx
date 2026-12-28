import { Onboarding } from './components/Onboarding'
import { Preview } from './components/Preview'
import { useStudioStore } from './store/studio'

export default function App() {
  const project = useStudioStore(state => state.project)
  const scene = useStudioStore(state => state.scene)
  return project && scene ? <Preview /> : <Onboarding />
}
