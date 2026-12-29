import * as vscode from 'vscode'
import { type Input } from '../concatenate/select'
import { type Store } from '../selection/store'
import { activeEditor, openEditors, pickOpenEditors, pickSource } from '../ui/sources'
import {
  add,
  concatenate,
  concatenateWithOptions,
  generateTree,
  withPicked,
  type Operation,
} from './operations'

type SourceControlArgument = vscode.SourceControlResourceState | vscode.SourceControlResourceGroup

export function register(store: Store): vscode.Disposable[] {
  const { registerCommand } = vscode.commands
  return [
    ...registerContext('resources', fromUris, store),
    ...registerContext('scm', fromSourceControl, store),
    registerCommand('concatenate.pick', () =>
      withPicked(pickSource('Choose what to concatenate', store), concatenate)
    ),
    registerCommand('concatenate.pickTree', () =>
      withPicked(pickSource('Choose what to include in the file tree', store), generateTree)
    ),
    registerCommand('concatenate.activeEditor', () => concatenate(activeEditor())),
    registerCommand('concatenate.openEditors', () => withPicked(pickOpenEditors(), concatenate)),
    registerCommand('concatenate.allOpenEditors', () => concatenate(openEditors())),
  ]
}

function registerContext<T extends unknown[]>(
  source: string,
  acquire: (...args: T) => Input[],
  store: Store
): vscode.Disposable[] {
  const operations: Record<string, Operation> = {
    run: concatenate,
    options: concatenateWithOptions,
    tree: generateTree,
    add: inputs => add(store, inputs),
  }
  return Object.entries(operations).map(([name, operation]) =>
    vscode.commands.registerCommand(`concatenate.${source}.${name}`, (...args: T) =>
      operation(acquire(...args))
    )
  )
}

function fromUris(primary?: unknown, selected?: unknown): Input[] {
  const candidates: unknown[] =
    Array.isArray(selected) && selected.length > 0 ? selected : [primary]
  return candidates.flatMap(candidate =>
    candidate instanceof vscode.Uri ? [{ uri: candidate }] : []
  )
}

function fromSourceControl(...args: SourceControlArgument[]): Input[] {
  return args
    .flatMap(argument => ('resourceStates' in argument ? argument.resourceStates : [argument]))
    .map(state => ({ uri: state.resourceUri }))
}
