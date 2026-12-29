import * as vscode from 'vscode'
import { hierarchy, type Overrides } from '../concatenate/options'
import { select, type Input } from '../concatenate/select'
import * as settings from '../config/settings'

interface OptionItem extends vscode.QuickPickItem {
  option?: keyof Overrides
}

export async function pickOptions(inputs: readonly Input[]): Promise<Overrides | undefined> {
  const { resources } = await select(inputs)
  const targets = resources.map(resource => resource.uri)
  const folders = resources
    .filter(resource => resource.type === 'directory')
    .map(resource => settings.get(resource.uri))
  const items: OptionItem[] = [
    separator('Output'),
    toggle('hierarchy', 'Include file hierarchy', [hierarchy(targets)]),
    {
      option: 'mode',
      label: 'Generate file hierarchy only',
      detail: 'Omits file contents and takes precedence over including the hierarchy.',
    },
  ]
  if (folders.length > 0) {
    const customNames = [...new Set(folders.map(folder => folder.customIgnoreFile))].join(' / ')
    items.push(
      separator('Filtering'),
      toggle(
        'gitIgnore',
        'Respect .gitignore',
        folders.map(folder => folder.gitIgnore)
      ),
      toggle(
        'customIgnore',
        `Respect ${customNames}`,
        folders.map(folder => folder.customIgnore)
      ),
      toggle('filterExtensions', 'Apply recursive extension filters', [true])
    )
  }
  const chosen = await vscode.window.showQuickPick(items, {
    title: 'Concatenate with Options',
    prompt: 'Options apply to this run only',
    canPickMany: true,
  })
  return chosen && changes(items, chosen)
}

function changes(items: readonly OptionItem[], chosen: readonly OptionItem[]): Overrides {
  const overrides: Overrides = {}
  for (const item of items) {
    if (!item.option) {
      continue
    }
    const enabled = chosen.includes(item)
    if (item.option === 'mode') {
      overrides.mode = enabled ? 'tree' : 'markdown'
    } else if (enabled !== item.picked) {
      overrides[item.option] = enabled
    }
  }
  return overrides
}

function toggle(
  option: Exclude<keyof Overrides, 'mode'>,
  label: string,
  defaults: readonly boolean[]
): OptionItem {
  const mixed = new Set(defaults).size > 1
  return {
    option,
    label,
    picked: defaults.every(Boolean),
    detail: mixed ? 'Folder settings differ. Leave unchecked to keep each setting.' : undefined,
  }
}

function separator(label: string): OptionItem {
  return { label, kind: vscode.QuickPickItemKind.Separator }
}
