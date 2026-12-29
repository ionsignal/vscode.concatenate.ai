import * as vscode from 'vscode'
import { type Issue, unique } from '../issue'
import { merge } from '../tree/merge'
import { type DirectoryNode, type FileNode } from '../tree/model'
import { walk } from '../tree/walk'
import { common } from '../vscode/uri'
import { traversal, workspace, type Overrides } from './options'
import { type ResourceType, type Selection } from './select'

export interface Collection {
  tree: DirectoryNode
  files: FileNode[]
  headerRoot?: vscode.Uri
  issues: Issue[]
}

export async function collect(
  selection: Selection,
  overrides: Overrides,
  token: vscode.CancellationToken
): Promise<Collection> {
  const targets = selection.resources.map(resource => resource.uri)
  const walks = await Promise.all(
    urisOf(selection, 'directory').map(folder =>
      walk(folder, { ...traversal(folder, overrides), token })
    )
  )
  const merged = merge({
    targets,
    folders: walks.map(result => result.tree),
    files: urisOf(selection, 'file'),
  })
  return {
    tree: merged.tree,
    files: merged.files,
    headerRoot: workspace(targets) ?? common(targets),
    issues: unique([...selection.issues, ...walks.flatMap(result => result.issues)]),
  }
}

function urisOf(selection: Selection, type: ResourceType): vscode.Uri[] {
  return selection.resources
    .filter(resource => resource.type === type)
    .map(resource => resource.uri)
}
