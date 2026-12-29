import { randomUUID } from 'node:crypto'
import * as vscode from 'vscode'
import { unique, type Resource } from '../concatenate/select'
import { identity } from '../vscode/uri'
import { deserialize, serialize, type SavedSelection, type State, type StoredState } from './model'

const KEY = 'concatenate.selections'

export class Store implements vscode.Disposable {
  private readonly changed = new vscode.EventEmitter<void>()
  readonly onDidChange = this.changed.event
  private state: State
  private pending: Promise<void> = Promise.resolve()

  constructor(private readonly memento: vscode.Memento) {
    this.state = deserialize(memento.get<StoredState>(KEY, { current: [], saved: [] }))
  }

  get current(): readonly Resource[] {
    return this.state.current
  }

  get saved(): readonly SavedSelection[] {
    return this.state.saved
  }

  add(resources: readonly Resource[]): Promise<void> {
    return this.update(state => ({
      ...state,
      current: unique([...state.current, ...resources]),
    }))
  }

  remove(resource: Resource): Promise<void> {
    const key = identity(resource.uri)
    return this.update(state => ({
      ...state,
      current: state.current.filter(({ uri }) => identity(uri) !== key),
    }))
  }

  replace(resources: readonly Resource[]): Promise<void> {
    return this.update(state => ({ ...state, current: resources }))
  }

  save(name: string): Promise<void> {
    return this.update(state => ({
      ...state,
      saved: [
        ...state.saved,
        { id: randomUUID(), name: this.requireName(name), resources: state.current },
      ],
    }))
  }

  rename(id: string, name: string): Promise<void> {
    return this.update(state => {
      const validName = this.requireName(name, id)
      return {
        ...state,
        saved: state.saved.map(selection =>
          selection.id === id ? { ...selection, name: validName } : selection
        ),
      }
    })
  }

  delete(id: string): Promise<void> {
    return this.update(state => ({
      ...state,
      saved: state.saved.filter(selection => selection.id !== id),
    }))
  }

  validate(name: string, id?: string): string | undefined {
    const candidate = name.trim()
    if (!candidate) {
      return 'Enter a selection name.'
    }
    const duplicate = this.state.saved.some(
      selection => selection.id !== id && selection.name.toLowerCase() === candidate.toLowerCase()
    )
    return duplicate ? `A selection named "${candidate}" already exists.` : undefined
  }

  dispose(): void {
    this.changed.dispose()
  }

  private requireName(name: string, id?: string): string {
    const problem = this.validate(name, id)
    if (problem) {
      throw new Error(problem)
    }
    return name.trim()
  }

  private update(change: (state: State) => State): Promise<void> {
    const mutation = this.pending.then(async () => {
      const next = change(this.state)
      await this.memento.update(KEY, serialize(next))
      this.state = next
      this.changed.fire()
    })
    this.pending = mutation.catch(() => undefined)
    return mutation
  }
}
