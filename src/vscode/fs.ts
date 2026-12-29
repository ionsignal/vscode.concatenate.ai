import * as vscode from 'vscode'
import { open, type FileHandle } from 'node:fs/promises'
import { TextDecoder } from 'node:util'

export const MAX_FILE_MIB = 8
const MAX_FILE_BYTES = MAX_FILE_MIB * 1024 * 1024
const BINARY_SAMPLE_BYTES = 512

export type FileRead =
  | {
      kind: 'text'
      text: string
    }
  | {
      kind: 'missing'
    }
  | {
      kind: 'binary'
    }
  | {
      kind: 'oversized'
    }
  | {
      kind: 'error'
      message: string
    }

export type DirectoryRead =
  | {
      kind: 'entries'
      entries: [string, vscode.FileType][]
    }
  | {
      kind: 'error'
      message: string
    }

export interface ReadOptions {
  strict?: boolean
}

type Loaded = Uint8Array | 'binary' | 'oversized'

export async function read(uri: vscode.Uri, options: ReadOptions = {}): Promise<FileRead> {
  try {
    const loaded = await (uri.scheme === 'file' ? loadLocal(uri.fsPath) : loadProvided(uri))
    if (typeof loaded === 'string') {
      return { kind: loaded }
    }

    return {
      kind: 'text',
      text: new TextDecoder('utf-8', { fatal: options.strict === true }).decode(loaded),
    }
  } catch (error) {
    if (isMissing(error)) {
      return { kind: 'missing' }
    }

    return {
      kind: 'error',
      message: message(error),
    }
  }
}

export async function list(uri: vscode.Uri): Promise<DirectoryRead> {
  try {
    return {
      kind: 'entries',
      entries: await vscode.workspace.fs.readDirectory(uri),
    }
  } catch (error) {
    return {
      kind: 'error',
      message: message(error),
    }
  }
}

export async function stat(uri: vscode.Uri): Promise<vscode.FileStat> {
  return vscode.workspace.fs.stat(uri)
}

export function isDirectory(type: vscode.FileType): boolean {
  return (type & vscode.FileType.Directory) === vscode.FileType.Directory
}

export function isFile(type: vscode.FileType): boolean {
  return (type & vscode.FileType.File) === vscode.FileType.File
}

export function isSymbolicLink(type: vscode.FileType): boolean {
  return (type & vscode.FileType.SymbolicLink) === vscode.FileType.SymbolicLink
}

export function isMissing(error: unknown): boolean {
  const code = errorCode(error)
  return code === 'FileNotFound' || code === 'ENOENT'
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return undefined
  }
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

async function loadLocal(filePath: string): Promise<Loaded> {
  const handle = await open(filePath)
  try {
    if (isBinary(await readStart(handle, BINARY_SAMPLE_BYTES))) {
      return 'binary'
    }
    const { size } = await handle.stat()
    return size > MAX_FILE_BYTES ? 'oversized' : await readStart(handle, size)
  } finally {
    await handle.close()
  }
}

async function loadProvided(uri: vscode.Uri): Promise<Loaded> {
  const { size } = await stat(uri)
  if (size > MAX_FILE_BYTES) {
    return 'oversized'
  }
  const bytes = await vscode.workspace.fs.readFile(uri)
  if (isBinary(bytes)) {
    return 'binary'
  }
  return bytes.length > MAX_FILE_BYTES ? 'oversized' : bytes
}

async function readStart(handle: FileHandle, limit: number): Promise<Uint8Array> {
  const buffer = Buffer.alloc(limit)
  let length = 0
  while (length < limit) {
    const { bytesRead } = await handle.read(buffer, length, limit - length, length)
    if (bytesRead === 0) {
      break
    }
    length += bytesRead
  }
  return buffer.subarray(0, length)
}

function isBinary(bytes: Uint8Array): boolean {
  return bytes.subarray(0, BINARY_SAMPLE_BYTES).includes(0)
}
