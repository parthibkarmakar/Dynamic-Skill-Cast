
# Contributing to Dynamic Skill-Cast

Thank you for your interest in Dynamic Skill-Cast (DSC).

Dynamic Skill-Cast is a proprietary software project. Contributions, modifications, and redistribution require prior written permission from the copyright holder.

## Development Setup

1. Obtain authorization to contribute to the project.
2. Clone the authorized repository.
3. Install the project dependencies:

   ```bash
   npm install
   ```

4. Configure your local environment using `.env.example`.
5. Start the development server:

   ```bash
   npm run dev
   ```

## Development Guidelines

- Use TypeScript for application development.
- Follow the existing Next.js App Router architecture.
- Maintain consistent formatting and naming conventions.
- Keep server-side credentials and secrets private.
- Never commit `.env.local`, private keys, or access tokens.
- Preserve Supabase Row Level Security (RLS) policies.
- Respect student privacy and data-sharing permissions.
- Avoid introducing unnecessary dependencies.

## Before Submitting Changes

Run the following checks:

```bash
npm run typecheck
npm run lint
npm run build
```

Ensure that your changes do not introduce regressions in authentication, authorization, dashboards, or database operations.

## Pull Request Guidelines

Every authorized pull request should:

- Have a clear and descriptive title.
- Explain the purpose of the changes.
- Include relevant screenshots for UI modifications.
- Describe any database migration requirements.
- Mention relevant issues or reported bugs.
- Include testing information.

## Reporting Issues

Report bugs and improvement suggestions through the repository's GitHub Issues section.

Do not publicly disclose security vulnerabilities.

## License and Ownership

Dynamic Skill-Cast is proprietary software.

All rights are reserved by the copyright holder. Contributions do not grant permission to independently distribute, sublicense, or commercially exploit the project.

Unauthorized use, copying, modification, or redistribution is prohibited.
