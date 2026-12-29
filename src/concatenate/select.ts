import * as vscode from 'vscode'
import { create, type Issue } from '../issue'
import * as fs from '../vscode/fs'
import { compare, identity, normalize } from '../vscode/uri'

export interface Selection {
  inputs: vscode.Uri[]
  targets: vscode.Uri[]
  files: vscode.Uri[]
  folders: vscode.Uri[]
  issues: Issue[]
}

interface Resource {
  type: 'file' | 'folder'
  uri: vscode.Uri
}

export async function select(
  uri: vscode.Uri | undefined,
  selected: readonly vscode.Uri[] | undefined
): Promise<Selection> {
  const candidates = selected && selected.length > 0 ? selected : uri ? [uri] : []
  const unique = new Map<string, vscode.Uri>()
  for (const candidate of candidates) {
    const target = normalize(candidate)
    const key = identity(target)
    if (!unique.has(key)) {
      unique.set(key, target)
    }
  }
  const inputs = [...unique.values()].sort(compare)
  const selection: Selection = { inputs, targets: [], files: [], folders: [], issues: [] }
  for (const result of await Promise.all(inputs.map(classify))) {
    if ('kind' in result) {
      selection.issues.push(result)
      continue
    }
    const group = result.type === 'file' ? selection.files : selection.folders
    group.push(result.uri)
    selection.targets.push(result.uri)
  }
  return selection
}

async function classify(uri: vscode.Uri): Promise<Resource | Issue> {
  try {
    const { type } = await fs.stat(uri)
    if (fs.isDirectory(type)) {
      return { type: 'folder', uri }
    }
    if (fs.isFile(type)) {
      return { type: 'file', uri }
    }
    return create('selection', uri, 'The selected resource is neither a file nor a directory.')
  } catch (error) {
    if (fs.isMissing(error)) {
      return { type: 'file', uri }
    }
    return create('selection', uri, fs.message(error))
  }
}
