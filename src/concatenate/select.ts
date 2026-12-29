import * as vscode from 'vscode'
import { create, type Issue } from '../issue'
import * as fs from '../vscode/fs'
import { compare, identity, normalize } from '../vscode/uri'

export type ResourceType = 'file' | 'directory'

export interface Input {
  uri: vscode.Uri
  type?: ResourceType
}

export interface Resource extends Input {
  type: ResourceType
}

export interface Selection {
  resources: Resource[]
  issues: Issue[]
}

export async function select(inputs: readonly Input[]): Promise<Selection> {
  const candidates = unique(inputs).sort((left, right) => compare(left.uri, right.uri))
  const selection: Selection = { resources: [], issues: [] }
  for (const result of await Promise.all(candidates.map(classify))) {
    if ('kind' in result) {
      selection.issues.push(result)
    } else {
      selection.resources.push(result)
    }
  }
  return selection
}

export function unique<T extends Input>(inputs: readonly T[]): T[] {
  const result = new Map<string, T>()
  for (const input of inputs) {
    const key = identity(input.uri)
    if (!result.has(key)) {
      result.set(key, input)
    }
  }
  return [...result.values()]
}

async function classify(input: Input): Promise<Resource | Issue> {
  const uri = normalize(input.uri)
  try {
    const { type } = await fs.stat(uri)
    if (fs.isDirectory(type)) {
      return { type: 'directory', uri }
    }
    if (fs.isFile(type)) {
      return { type: 'file', uri }
    }
    return create('selection', uri, 'The selected resource is neither a file nor a directory.')
  } catch (error) {
    if (!fs.isMissing(error)) {
      return create('selection', uri, fs.message(error))
    }
    return input.type === 'directory'
      ? create('selection', uri, 'The selected directory no longer exists.')
      : { type: 'file', uri }
  }
}
