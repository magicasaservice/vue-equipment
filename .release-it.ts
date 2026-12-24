import type { Config } from 'release-it'

const releaseNotes = '.release-notes/v${version}.md'

const writeReleaseNotes = [
  'claude --print',
  '"/engineering-standards:maas-release-notes Write the release notes for v${version} of https://${repo.host}/${repo.repository}, the previous release is ${latestTag}. Save them as ' +
    releaseNotes +
    '."',
  '--plugin-url https://github.com/magicasaservice/skills/archive/refs/heads/main.zip',
  '--allowedTools "Bash(git log *),Bash(git diff *),Bash(git show *),Edit(.release-notes/**)"',
  '--permission-prompts none',
  '< /dev/null',
].join(' ')

export default {
  hooks: {
    // Notes that are already there are kept, so a second attempt reuses them
    'after:bump': 'test -f ' + releaseNotes + ' || ' + writeReleaseNotes,
  },
  git: {
    commit: true,
    tag: true,
    push: true,
    commitMessage: 'release: v${version}',
    requireCleanWorkingDir: true,
    requireBranch: 'main',
  },
  github: {
    release: true,
    releaseNotes: 'cat ' + releaseNotes,
  },
  npm: {
    allowSameVersion: true,
  },
  plugins: {
    '@release-it/bumper': {
      in: 'package.json',
      out: ['package.json', 'packages/*/package.json', 'apps/*/package.json'],
    },
  },
} satisfies Config
