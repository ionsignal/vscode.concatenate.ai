import * as path from 'node:path'
import * as vscode from 'vscode'
import { create, type Issue } from '../issue'
import { isDirectory, isFile, isSymbolicLink, list } from '../vscode/fs'
import { display, normalize } from '../vscode/uri'
import { extend, ignores, scope, type IgnoreChain } from './ignore'
import { file, folder, sort, type DirectoryNode, type TreeNode } from './model'

export interface WalkOptions {
  extensions?: ReadonlySet<string>
  ignoreFiles: readonly string[]
  token?: vscode.CancellationToken
}

export interface WalkResult {
  tree: DirectoryNode
  issues: Issue[]
}

export async function walk(rootUri: vscode.Uri, options: WalkOptions): Promise<WalkResult> {
  const root = normalize(rootUri)
  const tree = folder(display(root), root)
  const issues: Issue[] = []
  if (insideGitDirectory(root)) {
    return { tree, issues }
  }
  const inherited = await scope(root, options.ignoreFiles)
  if (inherited.kind === 'error') {
    return { tree, issues: [inherited.issue] }
  }
  if (inherited.kind === 'included') {
    tree.children = await scan(root, inherited.path, inherited.chains, options, issues)
    sort(tree)
  }
  return { tree, issues }
}

async function scan(
  directory: vscode.Uri,
  relativePath: string,
  chains: readonly IgnoreChain[],
  options: WalkOptions,
  issues: Issue[]
): Promise<TreeNode[]> {
  if (options.token?.isCancellationRequested) {
    return []
  }
  const local = await extend(chains, directory, relativePath)
  if (local.kind === 'error') {
    issues.push(local.issue)
    return []
  }
  const result = await list(directory)
  if (result.kind === 'error') {
    issues.push(create('directory', directory, result.message))
    return []
  }
  const nodes: TreeNode[] = []
  for (const [name, type] of result.entries) {
    if (isSymbolicLink(type) || name === '.git') {
      continue
    }
    const entryPath = path.posix.join(relativePath, name)
    const isFolder = isDirectory(type)
    if (ignores(local.chains, entryPath, isFolder)) {
      continue
    }
    const uri = normalize(vscode.Uri.joinPath(directory, name))
    if (isFolder) {
      const node = folder(name, uri)
      node.children = await scan(uri, entryPath, local.chains, options, issues)
      nodes.push(node)
    } else if (isFile(type) && included(name, options.extensions)) {
      nodes.push(file(uri))
    }
  }
  return nodes
}

function insideGitDirectory(uri: vscode.Uri): boolean {
  return uri.path.split('/').includes('.git')
}

function included(name: string, extensions?: ReadonlySet<string>): boolean {
  if (!extensions) {
    return true
  }
  const extension = path.posix.extname(name).slice(1).toLowerCase()
  return extensions.has(extension)
}
