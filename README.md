# Concatenate for AI

Combine files and folders into a single Markdown document, ready to paste into your AI assistant of choice.

Pick files from the Explorer, open editors, or Source Control. If you regularly work with the same set of files, save the selection and reuse it later.

Everything runs locally. The extension opens a new, unsaved document and never uploads your files.

![Demonstration of selecting multiple files](https://raw.githubusercontent.com/ionsignal/vscode.concatenate.ai/main/assets/demo.gif)

## Getting started

1. Select files, folders, or both in the VS Code Explorer.
2. Right-click and open the **Concatenate for AI** submenu.
3. Choose **Concatenate**.

To change which files are included or add a file tree, choose **Concatenate with Options...** instead. These options apply to the current run only.

If you only need the directory structure, choose **Generate File Tree**.

## Other ways to select files

Open the Command Palette and search for `Concatenate for AI`.

| Command | What it does |
| --- | --- |
| Concatenate... | Choose files, folders, editors, or a saved selection. |
| Active Editor | Include the file you're currently editing. |
| Open Editors... | Pick individual files from your open tabs. |
| All Open Editors | Include all open text files. |
| Saved Selection... | Choose a previously saved selection. |
| Generate File Tree... | Create a file tree without file contents. |

You can also right-click an editor tab or a group of changes in Source Control.

The extension reads saved file contents. Save any pending edits first. Untitled editors are skipped.

## Save and reuse selections

Expand **Concatenate for AI** in the Explorer to manage your selections.

Drag files and folders into the view, or right-click them and choose **Add to Current Selection**. Once you have everything you need, choose **Save Selection As...** and give it a name.

Saved selections belong to the current workspace. You can run them directly, rename them, or load them back into the current selection.

Only file and folder references are saved. Each run reads their latest contents.

## Filtering files

When scanning folders, the extension respects `.gitignore`, `.concatenateignore`, and your configured file extensions.

For example, create a `.concatenateignore` file in your project root to leave out generated files and tests without changing your Git configuration:

```gitignore
dist/
coverage/
*.test.ts
package-lock.json
```

Custom ignore files use `.gitignore` syntax and can also be placed in subdirectories.

Files you select explicitly bypass these filters. If you select a file and its parent folder, the file appears only once.

Folder scans skip `.git` directories and symbolic links.

## Output format

Each file starts with a `File:` header followed by its path and contents.

Paths are relative to the workspace folder when possible. Otherwise, the extension uses a common base path or the full resource URI.

Directories come first, followed by files, with both sorted alphabetically.

| File type | Content fence |
| --- | --- |
| `.md`, `.mdx`, `.markdown` | Four backticks |
| Other text files | Three backticks |

You can optionally include a file tree at the top of the document, rendered as a fenced `text` block.

Empty, missing, and binary files get a short placeholder instead of a code block. Read errors appear alongside the affected file. Problems accessing folders or ignore files appear in a `Discovery issues:` section.

If no files match, concatenation won't open an empty document.

## Settings

Search for `Concatenate for AI` in VS Code Settings.

| Setting | Default | Description |
| --- | --- | --- |
| `concatenate.prependFileHierarchy` | `false` | Include a file tree at the top of the document. |
| `concatenate.respectGitIgnore` | `true` | Apply `.gitignore` rules when scanning folders. |
| `concatenate.respectCustomIgnore` | `true` | Apply custom ignore rules when scanning folders. |
| `concatenate.customIgnoreFile` | `.concatenateignore` | Name of the custom ignore file. Must be a filename, not a path. |
| `concatenate.recursiveSearchFileExtensions` | `["md", "mdx", "ts", "js", "tsx", "jsx", "json", "py", "go", "rs", "java"]` | File extensions to include when scanning folders. |

Extensions are case-insensitive. Both `ts` and `.ts` work.

## Building from source

Requires Node.js, npm, and VS Code `^1.110.0`.

```sh
npm install
npm run compile
npm run lint
```

Run `npm run check` to compile and lint in one step.

## Feedback and contributions

Report issues and contribute at [github.com/ionsignal/vscode.concatenate.ai](https://github.com/ionsignal/vscode.concatenate.ai).

## License

MIT
