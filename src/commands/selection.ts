import * as vscode from 'vscode'
import { type SavedSelection } from '../selection/model'
import { type Store } from '../selection/store'
import { type ResourceItem, type SavedItem } from '../selection/view'
import { activeEditor, pickSaved, pickSource } from '../ui/sources'
import {
  add,
  commit,
  concatenate,
  concatenateWithOptions,
  generateTree,
  withPicked,
} from './operations'

export function register(store: Store): vscode.Disposable[] {
  const { registerCommand } = vscode.commands
  return [
    registerCommand('concatenate.selection.run', () => concatenate(store.current)),
    registerCommand('concatenate.selection.options', () => concatenateWithOptions(store.current)),
    registerCommand('concatenate.selection.tree', () => generateTree(store.current)),
    registerCommand('concatenate.selection.add', () =>
      withPicked(pickSource('Choose what to add to the selection'), inputs => add(store, inputs))
    ),
    registerCommand('concatenate.selection.addActiveEditor', () => add(store, activeEditor())),
    registerCommand('concatenate.selection.remove', ({ resource }: ResourceItem) =>
      commit(store.remove(resource))
    ),
    registerCommand('concatenate.selection.clear', () => clear(store)),
    registerCommand('concatenate.selection.save', () => save(store)),
    registerCommand('concatenate.selection.load', async () => {
      const selection = await pickSaved(store)
      if (selection) {
        await load(store, selection)
      }
    }),
    registerCommand('concatenate.saved.pick', async () => {
      const selection = await pickSaved(store)
      if (selection) {
        await concatenate(selection.resources)
      }
    }),
    registerCommand('concatenate.saved.run', ({ selection }: SavedItem) =>
      concatenate(selection.resources)
    ),
    registerCommand('concatenate.saved.options', ({ selection }: SavedItem) =>
      concatenateWithOptions(selection.resources)
    ),
    registerCommand('concatenate.saved.tree', ({ selection }: SavedItem) =>
      generateTree(selection.resources)
    ),
    registerCommand('concatenate.saved.load', ({ selection }: SavedItem) => load(store, selection)),
    registerCommand('concatenate.saved.rename', ({ selection }: SavedItem) =>
      rename(store, selection)
    ),
    registerCommand('concatenate.saved.delete', ({ selection }: SavedItem) =>
      remove(store, selection)
    ),
  ]
}

async function clear(store: Store): Promise<void> {
  if (store.current.length > 0 && (await confirm('Clear the current selection?', 'Clear'))) {
    await commit(store.replace([]))
  }
}

async function save(store: Store): Promise<void> {
  if (store.current.length === 0) {
    vscode.window.showInformationMessage('The current selection is empty.')
    return
  }
  const name = await promptName(store)
  if (name !== undefined && (await commit(store.save(name)))) {
    vscode.window.showInformationMessage(`Saved selection "${name.trim()}".`)
  }
}

async function load(store: Store, selection: SavedSelection): Promise<void> {
  const approved =
    store.current.length === 0 ||
    (await confirm(`Replace the current selection with "${selection.name}"?`, 'Replace'))
  if (approved) {
    await commit(store.replace(selection.resources))
  }
}

async function rename(store: Store, selection: SavedSelection): Promise<void> {
  const name = await promptName(store, selection)
  if (name !== undefined) {
    await commit(store.rename(selection.id, name))
  }
}

async function remove(store: Store, selection: SavedSelection): Promise<void> {
  if (await confirm(`Delete the saved selection "${selection.name}"?`, 'Delete')) {
    await commit(store.delete(selection.id))
  }
}

function promptName(store: Store, selection?: SavedSelection): Thenable<string | undefined> {
  return vscode.window.showInputBox({
    prompt: 'Selection name',
    value: selection?.name,
    validateInput: name => store.validate(name, selection?.id),
  })
}

async function confirm(question: string, action: string): Promise<boolean> {
  return (await vscode.window.showWarningMessage(question, { modal: true }, action)) === action
}
