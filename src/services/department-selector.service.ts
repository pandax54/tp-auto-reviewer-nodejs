export interface DepartmentSelection {
  department: string | null
  rule: string | null
}

interface DepartmentRule {
  department: string
  name: string
  matches: (input: { repoFullName: string; normalizedRepoName: string }) => boolean
}

function normalizeRepoName(repoFullName: string): string {
  const repoName = repoFullName.split('/').pop() ?? repoFullName
  return repoName.toLowerCase().replace(/[^a-z0-9]/g, '')
}

const departmentRules: DepartmentRule[] = [
  {
    department: 'BE',
    name: 'repo-name-address-book',
    matches: ({ repoFullName, normalizedRepoName }) =>
      /address[\s\-_]*book/i.test(repoFullName) ||
      normalizedRepoName.includes('addressbook'),
  },
]

export function selectDepartmentFromRepoName(
  repoFullName: string,
): DepartmentSelection {
  const normalizedRepoName = normalizeRepoName(repoFullName)

  for (const rule of departmentRules) {
    if (rule.matches({ repoFullName, normalizedRepoName })) {
      return {
        department: rule.department,
        rule: rule.name,
      }
    }
  }

  return {
    department: null,
    rule: null,
  }
}
