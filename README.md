# Dynamic Skill-Cast

**AI Assisted Technical Capability Platform**

Dynamic Skill-Cast (DSC) is a locally runnable Next.js application for evidence-led technical capability assessment. Students connect GitHub and choose repositories for analysis; Gemini produces an evidence-linked skill assessment. Approved recruiters can publish openings, compare publicly shared student assessments with role requirements, and save candidates. Approved College / TPO teams can invite students who explicitly opt in to share assessment summaries and track cohort readiness.

## Technology

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS 4
- Supabase Auth and PostgreSQL with Row Level Security (RLS)
- Google Gemini API (`gemini-3.8-flash` by default)
- GitHub App with read-only Repository Contents and Metadata permissions

## Prerequisites

- Node.js 22 LTS (Node.js 20.9+ is the minimum for this Next.js version)
- npm and VS Code
- Your own Supabase project, Google AI Studio API key, and registered GitHub App

## First-time local setup (Windows)

1. Extract the project to `C:\DSC` or another development folder and open it in VS Code.
2. Copy `.env.example` to `.env.local`.
3. Fill in the values in `.env.local` using your service credentials. Never paste secrets into chat or commit `.env.local`.
4. In Supabase Dashboard → SQL Editor, execute the migration files in this exact order for a fresh database:

   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_institution_student_shortlisting.sql`
   - `supabase/migrations/003_organization_verification.sql`
   - `supabase/migrations/004_profile_suspension.sql`

   Run each complete file once, in order, before signing up test users. Do not rerun migrations against an existing database simply because you are setting up the project locally. Check the existing database schema first.

5. In Supabase Authentication → URL Configuration, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect allow list.
6. In your GitHub App settings, set the user authorization callback URL to `http://localhost:3000/api/github/oauth/callback` and the separate setup URL to `http://localhost:3000/api/github/install/callback`. Do not use the same callback for both. Leave automatic user authorization during installation disabled. Disable webhooks, subscribe to no events, allow installation on any account, and grant only Repository Contents: Read-only and Metadata: Read-only.
7. Set `PLATFORM_ADMIN_EMAILS` to the email address of the account you will use to approve Recruiter and College / TPO registrations. Multiple addresses can be comma-separated.
8. Run these commands in the VS Code terminal (PowerShell):

   ```powershell
   npm install
   npm run typecheck
   npm run lint
   npm run dev
   ```

9. Open `http://localhost:3000`.

## Environment variables

See `.env.example` for the full placeholder list.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Canonical application URL |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_MODEL` | Gemini model; defaults to `gemini-3.8-flash` |
| `GITHUB_APP_ID` | Numeric GitHub App ID |
| `GITHUB_APP_SLUG` | GitHub App URL slug |
| `GITHUB_CLIENT_ID` | GitHub App Client ID |
| `GITHUB_CLIENT_SECRET` | GitHub App client secret |
| `GITHUB_APP_PRIVATE_KEY_BASE64` | Base64-encoded GitHub App private key |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | 32-byte encryption key (64 hexadecimal characters) |
| `PLATFORM_ADMIN_EMAILS` | Comma-separated administrator email allow-list |

### Generate the local encryption key (PowerShell)

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the output into `GITHUB_TOKEN_ENCRYPTION_KEY` in `.env.local`.

### Encode your GitHub App private key (PowerShell)

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\DSC\secrets\dynamic-skill-cast.private-key.pem'))
```

Keep the original `.pem` file private. Never commit or share it.

## GitHub student connection flow

1. A signed-in student clicks **Authorize GitHub**. DSC uses a state cookie and PKCE and encrypts access and refresh tokens before storing them.
2. The student clicks **Install app** and chooses which repositories the GitHub App can read.
3. GitHub returns to the separate setup URL. The server verifies the installation belongs to the authorized GitHub user and this GitHub App.
4. DSC creates short-lived installation tokens and reads only repositories made available to that installation.
5. For an assessment, repository metadata, README text, and a capped selection of source-code excerpts are sent to Gemini.

**Student privacy:** Private repository contents are processed by the DSC server, and selected evidence is sent to Google Gemini for assessment. Students see a confirmation before each repository analysis. Raw source files are not saved as application records. Recruiters can see assessment summaries only when students enable public profiles. Students who join an institution explicitly consent to sharing their name, email, graduation year, and assessment summaries with that institution's administrators. They can leave later.

## Roles and workflows

- **Student:** Self-service registration, GitHub connection, repository assessment, assessment history, profile visibility control, and optional institution membership.
- **Recruiter:** Registration requires administrator approval; publish job openings, match candidates who made profiles public, and save candidates.
- **College / TPO:** Registration requires administrator approval; create an institution workspace, share an invite code, and view voluntarily joined students.
- **Platform administrator:** `/admin` is restricted to email addresses in `PLATFORM_ADMIN_EMAILS`; approve or reject pending Recruiter and College / TPO accounts.

## Important scoring and matching limitations

- Gemini readiness and job-fit scores are advisory estimates, not certifications or automatic hiring decisions.
- Repository analysis inspects metadata, README text, and a limited number of source files. Very large repositories may not have every file inspected.
- The application does not claim tests passed or code executed unless repository evidence establishes that.
- Recruiter candidate matching uses up to 40 public student profiles per run. Private profiles are excluded.
- College analytics include only students who voluntarily join using the institution invite code.

## Security notes

- Keep all server-side secrets private. Never prefix server-only secrets with `NEXT_PUBLIC_`.
- `SUPABASE_SECRET_KEY` bypasses RLS and must only be used in protected server-side code.
- GitHub user access and refresh tokens are encrypted with AES-256-GCM before storage.
- Student email addresses are stored separately from recruiter-visible profiles.
- `.gitignore` excludes `.env*` (except `.env.example`), `.pem`, `.key`, `node_modules`, and build output.
- Before public launch, configure production callback URLs, email delivery, backups, monitoring, rate limiting, and complete a security review.

## Troubleshooting

- **Supabase configuration missing:** Check `.env.local` and restart the development server after editing.
- **Database table not found:** Verify that all four migration files were applied in order on a fresh database.
- **Email confirmation not arriving:** Check Supabase Auth email settings and spam.
- **GitHub OAuth callback mismatch:** Verify the user authorization callback URL.
- **GitHub installation callback mismatch:** Verify the separate setup URL.
- **No repositories listed:** Revisit GitHub installation access from the student dashboard.
- **Gemini request fails:** Check the API key, configured model, and remaining quota.
- **Admin approval page redirects away:** Verify `PLATFORM_ADMIN_EMAILS` and restart Next.js.

## Validation

The project has previously been checked with `npm run lint` and `npm run typecheck`. Run these commands again after installing dependencies and applying code changes. Also run `npm run build` locally before deployment.