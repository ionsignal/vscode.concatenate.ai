import * as vscode from 'vscode'
import { run } from '../concatenate/run'
import { select, type Input } from '../concatenate/select'
import { type Store } from '../selection/store'
import { pickOptions } from '../ui/options'
import { type Acquired } from '../ui/sources'
import { message } from '../vscode/fs'

export type Operation = (inputs: readonly Input[]) => Promise<void>

export const concatenate: Operation = inputs => run(inputs)

export const generateTree: Operation = inputs => run(inputs, { mode: 'tree' })

export const concatenateWithOptions: Operation = async inputs => {
  const overrides = inputs.length > 0 ? await pickOptions(inputs) : {}
  if (overrides) {
    await run(inputs, overrides)
  }
}

export async function withPicked(picked: Promise<Acquired>, operation: Operation): Promise<void> {
  const inputs = await picked
  if (inputs) {
    await operation(inputs)
  }
}

export async function add(store: Store, inputs: readonly Input[]): Promise<void> {
  if (inputs.length === 0) {
    vscode.window.showInformationMessage('No files or directories selected.')
    return
  }
  const { resources, issues } = await select(inputs)
  if (issues.length > 0) {
    vscode.window.showWarningMessage(
      `Could not add ${issues.length} of ${resources.length + issues.length} resources: ${issues[0].message}`
    )
  }
  if (resources.length > 0 && (await commit(store.add(resources)))) {
    vscode.window.setStatusBarMessage(
      `Resources in current selection: ${store.current.length}`,
      3000
    )
  }
}

export async function commit(mutation: Promise<void>): Promise<boolean> {
  try {
    await mutation
    return true
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to update selections: ${message(error)}`)
    return false
  }
}
