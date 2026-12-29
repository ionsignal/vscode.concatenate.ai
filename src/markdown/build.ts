import * as path from 'node:path'
import * as vscode from 'vscode'
import { type Issue } from '../issue'
import { type FileNode } from '../tree/model'
import { MAX_FILE_MIB, read } from '../vscode/fs'
import { display, relative } from '../vscode/uri'

const MAX_DOCUMENT_MIB = 32
const MAX_DOCUMENT_BYTES = MAX_DOCUMENT_MIB * 1024 * 1024

type Outcome = 'handled' | 'oversized' | 'failed'

export type Counts = Record<Outcome, number>

export class Markdown {
  private readonly parts: string[] = []
  private size = 0

  get content(): string {
    return this.parts.join('')
  }

  section(title: string): void {
    this.write(this.parts.length > 0 ? `\n\n${title}` : title)
  }

  append(...lines: string[]): void {
    for (const line of lines) {
      this.write(`\n${line}`)
    }
  }

  private write(text: string): void {
    this.size += Buffer.byteLength(text)
    if (this.size > MAX_DOCUMENT_BYTES) {
      throw new Error(
        `The document exceeds the ${MAX_DOCUMENT_MIB} MiB limit. Select fewer resources or exclude more files.`
      )
    }
    this.parts.push(text)
  }
}

export async function build(
  markdown: Markdown,
  files: readonly FileNode[],
  root: vscode.Uri | undefined,
  token: vscode.CancellationToken
): Promise<Counts> {
  const counts: Counts = { handled: 0, oversized: 0, failed: 0 }
  for (const file of files) {
    if (token.isCancellationRequested) {
      break
    }
    const outcome = await appendFile(markdown, file, root)
    counts[outcome]++
  }
  return counts
}

export function appendIssues(
  markdown: Markdown,
  issues: readonly Issue[],
  root: vscode.Uri | undefined
): void {
  if (issues.length === 0) {
    return
  }
  const entries = issues.map(
    issue => `- ${title(issue)}: ${location(issue.uri, root)} — ${issue.message}`
  )
  markdown.section('Discovery issues:')
  markdown.append('', ...entries)
}

async function appendFile(
  markdown: Markdown,
  file: FileNode,
  root: vscode.Uri | undefined
): Promise<Outcome> {
  markdown.section(`File: ${location(file.uri, root)}`)
  const result = await read(file.uri)
  switch (result.kind) {
    case 'text':
      markdown.append(...formatText(extension(file), result.text))
      return 'handled'
    case 'missing':
      markdown.append('(file not found)')
      return 'handled'
    case 'binary':
      markdown.append('(Binary file omitted)')
      return 'handled'
    case 'oversized':
      markdown.append(`(File omitted: exceeds the ${MAX_FILE_MIB} MiB limit)`)
      return 'oversized'
    case 'error':
      markdown.append('```error', `Error reading file: ${result.message}`, '```')
      return 'failed'
  }
}

function formatText(fileExtension: string, content: string): string[] {
  if (content.trim() === '') {
    return ['(empty file)']
  }
  const delimiter = fence(fileExtension)
  return [`${delimiter}${fileExtension}`, content, delimiter]
}

function fence(fileExtension: string): string {
  return fileExtension === 'md' || fileExtension === 'mdx' || fileExtension === 'markdown'
    ? '````'
    : '```'
}

function title(issue: Issue): string {
  switch (issue.kind) {
    case 'selection':
      return 'Selected resource unavailable'
    case 'ignore':
      return `${display(issue.uri)} unavailable`
    case 'directory':
      return 'Directory unavailable'
  }
}

function location(uri: vscode.Uri, root: vscode.Uri | undefined): string {
  if (root) {
    const relativePath = relative(root, uri)
    if (relativePath && !outside(relativePath)) {
      return relativePath
    }
  }
  return uri.toString()
}

function outside(relativePath: string): boolean {
  return relativePath === '..' || relativePath.startsWith('../')
}

function extension(file: FileNode): string {
  return path.posix.extname(file.uri.path).slice(1).toLowerCase()
}
