import { type DirectoryNode, type TreeNode } from './model'

export function* render(root: DirectoryNode): Generator<string> {
  yield root.name
  yield* children(root.children, '')
}

function* children(nodes: readonly TreeNode[], prefix: string): Generator<string> {
  for (const [index, node] of nodes.entries()) {
    const last = index === nodes.length - 1
    yield `${prefix}${last ? '└─ ' : '├─ '}${node.name}`
    if (node.type === 'directory') {
      yield* children(node.children, `${prefix}${last ? '   ' : '|  '}`)
    }
  }
}
