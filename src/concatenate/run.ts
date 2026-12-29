import * as vscode from 'vscode'
import { collect } from './collect'
import { type Issue } from '../issue'
import { message } from '../vscode/fs'
import { render } from '../tree/render'
import { select, type Input } from './select'
import { type DirectoryNode } from '../tree/model'
import { hierarchy, type Overrides } from './options'
import { appendIssues, build, Markdown, type Counts } from '../markdown/build'

interface Output {
  content: string
  issues: readonly Issue[]
  counts?: Counts
}

export async function run(inputs: readonly Input[], overrides: Overrides = {}): Promise<void> {
  if (inputs.length === 0) {
    vscode.window.showInformationMessage('No files or directories selected.')
    return
  }
  const output = await prepare(inputs, overrides)
  if (!output) {
    return
  }
  try {
    const document = await vscode.workspace.openTextDocument({
      content: output.content,
      language: 'markdown',
    })
    await vscode.window.showTextDocument(document)
    report(output)
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to create document: ${message(error)}`)
  }
}

async function prepare(
  inputs: readonly Input[],
  overrides: Overrides
): Promise<Output | undefined> {
  try {
    return await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: overrides.mode === 'tree' ? 'Generating file tree' : 'Concatenating files',
        cancellable: true,
      },
      (_progress, token) => generate(inputs, overrides, token)
    )
  } catch (error) {
    vscode.window.showErrorMessage(`Failed to concatenate: ${message(error)}`)
    return undefined
  }
}

async function generate(
  inputs: readonly Input[],
  overrides: Overrides,
  token: vscode.CancellationToken
): Promise<Output | undefined> {
  const selection = await select(inputs)
  const collection = await collect(selection, overrides, token)
  if (token.isCancellationRequested) {
    return undefined
  }
  const { files, headerRoot, issues, tree } = collection
  const treeOnly = overrides.mode === 'tree'
  const available = treeOnly ? selection.resources : files
  if (available.length === 0) {
    reportEmpty(issues)
    return undefined
  }
  const markdown = new Markdown()
  const targets = selection.resources.map(resource => resource.uri)
  if (treeOnly || hierarchy(targets, overrides)) {
    appendTree(markdown, tree)
  }
  appendIssues(markdown, issues, headerRoot)
  const counts = treeOnly ? undefined : await build(markdown, files, headerRoot, token)
  if (token.isCancellationRequested) {
    return undefined
  }
  return { content: markdown.content, issues, counts }
}

function appendTree(markdown: Markdown, tree: DirectoryNode): void {
  markdown.section(`File Hierarchy (from ${tree.name}):`)
  markdown.append('```text')
  for (const line of render(tree)) {
    markdown.append(line)
  }
  markdown.append('```')
}

function reportEmpty(issues: readonly Issue[]): void {
  if (issues.length === 0) {
    vscode.window.showWarningMessage('No matching files found to concatenate.')
    return
  }
  vscode.window.showErrorMessage(
    `Could not concatenate any files because ${summary(issues)} blocked selection or traversal.`
  )
}

function report({ counts, issues }: Output): void {
  const problems: string[] = []
  if (counts?.oversized) {
    problems.push(`Omitted ${plural(counts.oversized, 'oversized file')}.`)
  }
  if (counts?.failed) {
    problems.push(`Failed to read ${plural(counts.failed, 'file')}.`)
  }
  if (issues.length > 0) {
    problems.push(`Output is partial: ${summary(issues)}.`)
  }
  if (problems.length === 0) {
    vscode.window.showInformationMessage(
      counts
        ? `Successfully concatenated ${counts.handled} files!`
        : 'Successfully generated file tree!'
    )
    return
  }
  const outcome = counts
    ? `Concatenated ${plural(counts.handled, 'file')}.`
    : 'Generated file tree.'
  vscode.window.showWarningMessage([outcome, ...problems].join(' '))
}

function summary(issues: readonly Issue[]): string {
  const categories: ReadonlyArray<readonly [Issue['kind'], string]> = [
    ['selection', 'selected resource'],
    ['ignore', 'ignore file'],
    ['directory', 'directory'],
  ]
  const details: string[] = []
  for (const [kind, name] of categories) {
    const count = issues.filter(issue => issue.kind === kind).length
    if (count > 0) {
      details.push(plural(count, name))
    }
  }
  return `${plural(issues.length, 'discovery issue')} (${details.join(', ')})`
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}
