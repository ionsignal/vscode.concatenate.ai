import * as vscode from 'vscode'

const SECTION = 'concatenate'
const DEFAULT_CUSTOM_IGNORE_FILE = '.concatenateignore'
const DEFAULT_RECURSIVE_EXTENSIONS = [
  'md',
  'mdx',
  'ts',
  'js',
  'tsx',
  'jsx',
  'json',
  'py',
  'go',
  'rs',
  'java',
] as const

export interface Settings {
  hierarchy: boolean
  gitIgnore: boolean
  customIgnore: boolean
  customIgnoreFile: string
  extensions: Set<string>
}

export function get(scope?: vscode.Uri): Settings {
  const configuration = vscode.workspace.getConfiguration(SECTION, scope ?? null)
  return {
    hierarchy: flag(configuration.get<unknown>('prependFileHierarchy'), false),
    gitIgnore: flag(configuration.get<unknown>('respectGitIgnore'), true),
    customIgnore: flag(configuration.get<unknown>('respectCustomIgnore'), true),
    customIgnoreFile: filename(
      configuration.get<unknown>('customIgnoreFile'),
      DEFAULT_CUSTOM_IGNORE_FILE
    ),
    extensions: extensions(
      configuration.get<unknown>('recursiveSearchFileExtensions'),
      DEFAULT_RECURSIVE_EXTENSIONS
    ),
  }
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function filename(value: unknown, fallback: string): string {
  const name = typeof value === 'string' ? value.trim() : ''
  const valid = name !== '' && name !== '.' && name !== '..' && !/[\\/]/.test(name)
  return valid ? name : fallback
}

function extensions(value: unknown, fallback: readonly string[]): Set<string> {
  const source: readonly unknown[] = Array.isArray(value) ? value : fallback
  const result = new Set<string>()
  for (const extension of source) {
    if (typeof extension !== 'string') {
      continue
    }
    const normalized = extension.trim().toLowerCase().replace(/^\./, '')
    if (normalized) {
      result.add(normalized)
    }
  }
  return result
}
