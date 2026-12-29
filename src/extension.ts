import * as vscode from 'vscode'
import * as resources from './commands/resources'
import * as selection from './commands/selection'
import { add } from './commands/operations'
import { Store } from './selection/store'
import { SelectionView } from './selection/view'

export function activate(context: vscode.ExtensionContext): void {
  const store = new Store(context.workspaceState)
  const view = new SelectionView(store, inputs => add(store, inputs))
  context.subscriptions.push(
    store,
    vscode.window.createTreeView('concatenate.selections', {
      treeDataProvider: view,
      dragAndDropController: view,
    }),
    ...resources.register(store),
    ...selection.register(store)
  )
}
