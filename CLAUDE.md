# CLAUDE.md

## Release notes

Follow the `maas-release-notes` skill from the `engineering-standards@maas`
plugin for every release note or changelog entry. If the skill isn’t listed,
the installed plugin is older than 1.3.0: run
`claude plugin marketplace update maas`, then
`claude plugin update engineering-standards@maas`, and read the skill before
writing.

Save the notes for a release as `.release-notes/v<version>.md`, for example
`.release-notes/v1.8.2.md`. `pnpm release` publishes that file as the GitHub
release. If the file is missing, the release has Claude write it first, with
the skill loaded from the skills repository.
