import * as vscode from 'vscode'
import { unique, type Input } from '../concatenate/select'
import { type SavedSelection } from '../selection/model'
import { type Store } from '../selection/store'

export type Acquired = readonly Input[] | undefined

interface SourceItem extends vscode.QuickPickItem {
  acquire?: () => Acquired | Promise<Acquired>
}

export function activeEditor(): Input[] {
  const uri = vscode.window.activeTextEditor?.document.uri
  return uri && isPersisted(uri) ? [{ uri }] : []
}

export function openEditors(): Input[] {
  const tabs = vscode.window.tabGroups.all.flatMap(group => group.tabs)
  return unique(
    tabs.flatMap(({ input }) =>
      input instanceof vscode.TabInputText && isPersisted(input.uri) ? [{ uri: input.uri }] : []
    )
  )
}

export async function pickOpenEditors(): Promise<Acquired> {
  const editors = openEditors()
  if (editors.length === 0) {
    return []
  }
  return vscode.window.showQuickPick(
    editors.map(({ uri }) => ({
      label: '',
      resourceUri: uri,
      iconPath: vscode.ThemeIcon.File,
      uri,
    })),
    { canPickMany: true, matchOnDescription: true, placeHolder: 'Select open editors' }
  )
}

export async function pickSource(placeHolder: string, store?: Store): Promise<Acquired> {
  const items: SourceItem[] = [
    { label: 'Active Editor', acquire: activeEditor },
    { label: 'Open Editors...', acquire: pickOpenEditors },
    { label: 'Files...', acquire: () => browse({ canSelectFiles: true }) },
    {
      label: 'Folders...',
      acquire: () => browse({ canSelectFiles: false, canSelectFolders: true }),
    },
  ]
  if (store) {
    items.push({
      label: 'Current Selection',
      description: String(store.current.length),
      acquire: () => store.current,
    })
    if (store.saved.length > 0) {
      items.push(
        { label: 'Saved Selections', kind: vscode.QuickPickItemKind.Separator },
        ...store.saved.map(selection => ({
          label: selection.name,
          description: String(selection.resources.length),
          acquire: () => selection.resources,
        }))
      )
    }
  }
  const item = await vscode.window.showQuickPick(items, { placeHolder })
  return item?.acquire?.()
}

export async function pickSaved(store: Store): Promise<SavedSelection | undefined> {
  if (store.saved.length === 0) {
    vscode.window.showInformationMessage('There are no saved selections.')
    return undefined
  }
  const item = await vscode.window.showQuickPick(
    store.saved.map(selection => ({
      label: selection.name,
      description: String(selection.resources.length),
      selection,
    })),
    { placeHolder: 'Choose a saved selection' }
  )
  return item?.selection
}

async function browse(options: vscode.OpenDialogOptions): Promise<Acquired> {
  const uris = await vscode.window.showOpenDialog({
    canSelectMany: true,
    openLabel: 'Select',
    ...options,
  })
  return uris?.map(uri => ({ uri }))
}

function isPersisted(uri: vscode.Uri): boolean {
  return uri.scheme !== 'untitled'
}
