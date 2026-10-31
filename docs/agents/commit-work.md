# Commit Work

After implementing work (whether on a ticket or independently), the agent MUST commit code with a meaningful message before proceeding. This ensures:

- Work is preserved in version history
- Other agents can review completed work
- CI/tests can verify finished work
- The repo stays in a clean, deployable state

This applies to:
- Work on tickets
- Independent bug fixes
- Feature development
- Documentation updates

Commit messages must follow: `[type] short description` where type is:
- `feat` - new feature
- `fix` - bug fix
- `docs` - documentation
- `refactor` - code restructuring
- `chore` - maintenance (config, deps, etc.)
- `test` - test changes

Example: `feat: add provider dashboard`

This rule replaces the implicit expectation that "committing happens when closing tickets" with an explicit, universal rule for all work.