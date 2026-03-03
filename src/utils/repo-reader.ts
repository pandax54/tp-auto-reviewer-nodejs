import fs from 'fs-extra'
import path from 'path'

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  'coverage',
  '.cache',
  '__pycache__',
  'vendor',
  '.vscode',
  '.idea',
  '.husky',
])

const IGNORED_FILES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  '.DS_Store',
  'thumbs.db',
])

const CODE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.py',
  '.rb',
  '.go',
  '.java',
  '.kt',
  '.rs',
  '.cs',
  '.php',
  '.swift',
  '.sql',
  '.graphql',
  '.gql',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.env.example',
  '.md',
  '.txt',
  '.html',
  '.css',
  '.scss',
  '.dockerfile',
  '.sh',
  '.prisma',
  '.proto',
])

const MAX_FILE_SIZE = 100_000 // 100KB per file
const MAX_TOTAL_SIZE = 500_000 // 500KB total context

export function readRepoAsContext(repoDir: string): string {
  const files: { path: string; content: string }[] = []
  let totalSize = 0

  function walk(dir: string, relativePath = ''): void {
    if (totalSize >= MAX_TOTAL_SIZE) return

    const entries = fs.readdirSync(dir, { withFileTypes: true })

    for (const entry of entries) {
      if (totalSize >= MAX_TOTAL_SIZE) break

      const fullPath = path.join(dir, entry.name)
      const relPath = path.join(relativePath, entry.name)

      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          walk(fullPath, relPath)
        }
      } else if (entry.isFile()) {
        if (IGNORED_FILES.has(entry.name)) continue

        const ext = path.extname(entry.name).toLowerCase()
        // Include files with known extensions OR no extension (like Dockerfile, Makefile)
        if (!CODE_EXTENSIONS.has(ext) && ext !== '') continue

        const stat = fs.statSync(fullPath)
        if (stat.size > MAX_FILE_SIZE) continue

        try {
          const content = fs.readFileSync(fullPath, 'utf-8')
          totalSize += content.length
          files.push({ path: relPath, content })
        } catch {
          // Skip files that can't be read (e.g., binary files without extension)
        }
      }
    }
  }

  walk(repoDir)

  // Build tree structure
  const tree = files.map((f) => f.path).join('\n')

  // Build file contents
  const contents = files
    .map((f) => `\n--- FILE: ${f.path} ---\n${f.content}`)
    .join('\n')

  return `## Repository Structure\n\`\`\`\n${tree}\n\`\`\`\n\n## File Contents\n${contents}`
}
