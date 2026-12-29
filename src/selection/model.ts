import * as vscode from 'vscode'
import { type Resource, type ResourceType } from '../concatenate/select'

export interface SavedSelection {
  id: string
  name: string
  resources: readonly Resource[]
}

export interface State {
  current: readonly Resource[]
  saved: readonly SavedSelection[]
}

interface StoredResource {
  uri: string
  type: ResourceType
}

interface StoredSelection {
  id: string
  name: string
  resources: StoredResource[]
}

export interface StoredState {
  current: StoredResource[]
  saved: StoredSelection[]
}

export function serialize(state: State): StoredState {
  return {
    current: state.current.map(serializeResource),
    saved: state.saved.map(selection => ({
      ...selection,
      resources: selection.resources.map(serializeResource),
    })),
  }
}

export function deserialize(stored: StoredState): State {
  return {
    current: stored.current.map(deserializeResource),
    saved: stored.saved.map(selection => ({
      ...selection,
      resources: selection.resources.map(deserializeResource),
    })),
  }
}

function serializeResource({ uri, type }: Resource): StoredResource {
  return { uri: uri.toString(), type }
}

function deserializeResource({ uri, type }: StoredResource): Resource {
  return { uri: vscode.Uri.parse(uri, true), type }
}
