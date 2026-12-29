import * as vscode from 'vscode'
import * as settings from '../config/settings'
import { type WalkOptions } from '../tree/walk'
import { identity, normalize } from '../vscode/uri'

export interface Overrides {
  mode?: 'markdown' | 'tree'
  hierarchy?: boolean
  gitIgnore?: boolean
  customIgnore?: boolean
  filterExtensions?: boolean
}

export function traversal(folder: vscode.Uri, overrides: Overrides): WalkOptions {
  const configuration = settings.get(folder)
  const ignoreFiles: string[] = []
  if (overrides.gitIgnore ?? configuration.gitIgnore) {
    ignoreFiles.push('.gitignore')
  }
  if (overrides.customIgnore ?? configuration.customIgnore) {
    ignoreFiles.push(configuration.customIgnoreFile)
  }
  return {
    extensions: overrides.filterExtensions === false ? undefined : configuration.extensions,
    ignoreFiles,
  }
}

export function hierarchy(targets: readonly vscode.Uri[], overrides: Overrides = {}): boolean {
  return overrides.hierarchy ?? settings.get(workspace(targets)).hierarchy
}

export function workspace(targets: readonly vscode.Uri[]): vscode.Uri | undefined {
  const [first, ...rest] = targets.map(target => vscode.workspace.getWorkspaceFolder(target)?.uri)
  if (!first) {
    return undefined
  }
  const shared = rest.every(folder => folder !== undefined && identity(folder) === identity(first))
  return shared ? normalize(first) : undefined
}
