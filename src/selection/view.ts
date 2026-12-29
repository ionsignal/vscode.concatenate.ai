import * as vscode from 'vscode'
import { type Input, type Resource } from '../concatenate/select'
import { type SavedSelection } from './model'
import { type Store } from './store'

const URI_LIST = 'text/uri-list'

interface GroupItem {
  kind: 'current' | 'saved'
}

export interface SavedItem {
  kind: 'selection'
  selection: SavedSelection
}

export interface ResourceItem {
  kind: 'resource'
  resource: Resource
  contextValue: 'currentResource' | 'savedResource'
}

type SelectionItem = GroupItem | SavedItem | ResourceItem

export class SelectionView
  implements vscode.TreeDataProvider<SelectionItem>, vscode.TreeDragAndDropController<SelectionItem>
{
  readonly dropMimeTypes = [URI_LIST]
  readonly dragMimeTypes: string[] = []
  readonly onDidChangeTreeData: vscode.Event<void>

  constructor(
    private readonly store: Store,
    private readonly add: (inputs: readonly Input[]) => Promise<void>
  ) {
    this.onDidChangeTreeData = store.onDidChange
  }

  getChildren(item?: SelectionItem): SelectionItem[] {
    if (!item) {
      return [{ kind: 'current' }, { kind: 'saved' }]
    }
    switch (item.kind) {
      case 'current':
        return resourceItems(this.store.current, 'currentResource')
      case 'saved':
        return this.store.saved.map(selection => ({ kind: 'selection', selection }))
      case 'selection':
        return resourceItems(item.selection.resources, 'savedResource')
      case 'resource':
        return []
    }
  }

  getTreeItem(item: SelectionItem): vscode.TreeItem {
    const { Collapsed, Expanded } = vscode.TreeItemCollapsibleState
    switch (item.kind) {
      case 'current':
        return Object.assign(new vscode.TreeItem('Current Selection', Expanded), {
          id: 'current',
          contextValue: 'currentSelection',
          description: String(this.store.current.length),
        })
      case 'saved':
        return Object.assign(new vscode.TreeItem('Saved Selections', Expanded), {
          id: 'saved',
          contextValue: 'savedSelections',
          description: String(this.store.saved.length),
        })
      case 'selection':
        return Object.assign(new vscode.TreeItem(item.selection.name, Collapsed), {
          id: item.selection.id,
          contextValue: 'savedSelection',
          description: String(item.selection.resources.length),
        })
      case 'resource':
        return resourceTreeItem(item)
    }
  }

  async handleDrop(
    _target: SelectionItem | undefined,
    dataTransfer: vscode.DataTransfer,
    token: vscode.CancellationToken
  ): Promise<void> {
    const list = await dataTransfer.get(URI_LIST)?.asString()
    if (!list || token.isCancellationRequested) {
      return
    }
    const uris = list
      .split('\n')
      .map(line => line.trim())
      .filter(line => line !== '' && !line.startsWith('#'))
    await this.add(uris.map(uri => ({ uri: vscode.Uri.parse(uri) })))
  }
}

function resourceItems(
  resources: readonly Resource[],
  contextValue: ResourceItem['contextValue']
): ResourceItem[] {
  return resources.map(resource => ({ kind: 'resource', resource, contextValue }))
}

function resourceTreeItem({ resource, contextValue }: ResourceItem): vscode.TreeItem {
  const item = new vscode.TreeItem(vscode.workspace.asRelativePath(resource.uri))
  item.resourceUri = resource.uri
  item.contextValue = contextValue
  item.iconPath = resource.type === 'directory' ? vscode.ThemeIcon.Folder : vscode.ThemeIcon.File
  return item
}
