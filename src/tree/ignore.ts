import { posix } from 'node:path'
import * as vscode from 'vscode'
import ignore, { type Ignore } from 'ignore'
import { create, type Issue } from '../issue'
import { MAX_FILE_MIB, message, read, stat } from '../vscode/fs'
import { identity, normalize, parent, relative } from '../vscode/uri'

interface IgnoreLayer {
  rules: Ignore
  base: string
}

export interface IgnoreChain {
  filename: string
  layers: readonly IgnoreLayer[]
}

interface LoadFailure {
  kind: 'error'
  issue: Issue
}

type LoadResult =
  | {
      kind: 'none'
    }
  | {
      kind: 'layer'
      layer: IgnoreLayer
    }
  | LoadFailure

export type ExtendResult =
  | {
      kind: 'chains'
      chains: readonly IgnoreChain[]
    }
  | LoadFailure

export type ScopeResult =
  | {
      kind: 'included'
      path: string
      chains: readonly IgnoreChain[]
    }
  | {
      kind: 'excluded'
    }
  | LoadFailure

type Match = 'ignored' | 'included' | undefined

export async function scope(
  directory: vscode.Uri,
  filenames: readonly string[]
): Promise<ScopeResult> {
  let chains: readonly IgnoreChain[] = filenames.map(filename => ({ filename, layers: [] }))
  let path = ''
  if (chains.length === 0) {
    return { kind: 'included', path, chains }
  }
  const target = normalize(directory)
  let current = await base(target)
  for (const part of descent(current, target)) {
    const result = await extend(chains, current, path)
    if (result.kind === 'error') {
      return result
    }
    chains = result.chains
    path = posix.join(path, part)
    if (ignores(chains, path, true)) {
      return { kind: 'excluded' }
    }
    current = vscode.Uri.joinPath(current, part)
  }
  return { kind: 'included', path, chains }
}

export async function extend(
  chains: readonly IgnoreChain[],
  directory: vscode.Uri,
  base: string
): Promise<ExtendResult> {
  const extended: IgnoreChain[] = []
  for (const chain of chains) {
    const result = await load(directory, base, chain.filename)
    if (result.kind === 'error') {
      return result
    }
    extended.push(
      result.kind === 'layer' ? { ...chain, layers: [...chain.layers, result.layer] } : chain
    )
  }
  return { kind: 'chains', chains: extended }
}

export function ignores(
  chains: readonly IgnoreChain[],
  entryPath: string,
  isDirectory: boolean
): boolean {
  return chains.some(chain => excludes(chain.layers, entryPath, isDirectory))
}

async function load(directory: vscode.Uri, base: string, filename: string): Promise<LoadResult> {
  const file = vscode.Uri.joinPath(directory, filename)
  const result = await read(file, { strict: true })
  switch (result.kind) {
    case 'missing':
      return { kind: 'none' }
    case 'binary':
      return failure(file, `The ${filename} file is binary.`)
    case 'oversized':
      return failure(file, `The ${filename} file exceeds the ${MAX_FILE_MIB} MiB limit.`)
    case 'error':
      return failure(file, `Unable to read ${filename}: ${result.message}`)
  }
  if (result.text.trim() === '') {
    return { kind: 'none' }
  }

  try {
    const rules = ignore()
    rules.add(result.text)
    return {
      kind: 'layer',
      layer: {
        rules,
        base,
      },
    }
  } catch (error) {
    return failure(file, `Unable to parse ${filename}: ${message(error)}`)
  }
}

function failure(file: vscode.Uri, reason: string): LoadFailure {
  return { kind: 'error', issue: create('ignore', file, reason) }
}

function excludes(
  layers: readonly IgnoreLayer[],
  entryPath: string,
  isDirectory: boolean
): boolean {
  let ignored = false
  for (const layer of layers) {
    const path = layerPath(layer, entryPath)
    if (!path) {
      continue
    }
    const result = test(layer.rules, isDirectory ? `${path}/` : path)
    if (result === 'ignored') {
      ignored = true
    } else if (result === 'included') {
      ignored = false
    }
  }
  return ignored
}

async function base(directory: vscode.Uri): Promise<vscode.Uri> {
  const repository = await repositoryRoot(directory)
  if (repository) {
    return repository
  }
  const workspace = vscode.workspace.getWorkspaceFolder(directory)
  return workspace ? normalize(workspace.uri) : directory
}

async function repositoryRoot(directory: vscode.Uri): Promise<vscode.Uri | undefined> {
  let current = normalize(directory)
  while (true) {
    if (await hasGitMarker(current)) {
      return current
    }
    const next = parent(current)
    if (identity(next) === identity(current)) {
      return undefined
    }
    current = next
  }
}

async function hasGitMarker(directory: vscode.Uri): Promise<boolean> {
  try {
    await stat(vscode.Uri.joinPath(directory, '.git'))
    return true
  } catch {
    return false
  }
}

function descent(root: vscode.Uri, target: vscode.Uri): string[] {
  const parts = relative(root, target)?.split('/').filter(Boolean) ?? []
  return parts[0] === '..' ? [] : parts
}

function layerPath(layer: IgnoreLayer, entryPath: string): string | undefined {
  if (layer.base === '') {
    return entryPath
  }
  const prefix = `${layer.base}/`
  if (!entryPath.startsWith(prefix)) {
    return undefined
  }
  return entryPath.slice(prefix.length)
}

function test(rules: Ignore, path: string): Match {
  const result = rules.test(path)
  if (result.ignored) {
    return 'ignored'
  }
  if (result.unignored) {
    return 'included'
  }
  return undefined
}
