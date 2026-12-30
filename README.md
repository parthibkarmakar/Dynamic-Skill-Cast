# Dynamic Skill-Cast

**AI Assisted Technical Capability Platform**

Dynamic Skill-Cast (DSC) is a locally runnable Next.js application for evidence-led technical capability assessment. Students connect GitHub and choose repositories for analysis; Gemini produces an evidence-linked skill assessment. Approved recruiters can publish openings, compare publicly shared student assessments with role requirements, and save candidates. Approved College / TPO teams can invite students who voluntarily join and independently choose whether to share their assessment summaries.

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
   - `supabase/migrations/005_student_analysis_sharing.sql`
   - `supabase/migrations/006_student_analysis_rls.sql`
   - `supabase/migrations/007_student_analysis_update_permission.sql`
   - `supabase/migrations/008_secure_suspension_function.sql`
   - `supabase/migrations/009_suspension_aware_approval.sql`

   Run each complete file once, in order, on a fresh database. Do not rerun migrations against an existing database simply because you are setting up the project locally. Check the existing database schema and applied migrations first. Some migrations may already have been applied manually during development.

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

1. A signed-in student clicks **Authorize GitHub**. DSC uses a state cookie and PKCE.
2. The student clicks **Install app** and chooses which repositories the GitHub App can read.
3. GitHub returns to the separate setup URL. The server verifies the installation belongs to the authorized GitHub user and this GitHub App.
4. DSC creates short-lived installation tokens and reads only repositories made available to that installation.
5. For an assessment, repository metadata, README text, and a capped selection of source-code excerpts are sent to Gemini.

**Student privacy:** Private repository contents are processed by the DSC server, and selected evidence is sent to Google Gemini for assessment. Raw source files are not saved as application records. Recruiters can see assessment summaries only when students enable public profile visibility. Students who join an institution share their name, email, and graduation year with that institution. Assessment summaries remain private unless the student separately enables institution assessment sharing. Students can disable sharing and can leave an institution.

## Roles and workflows

- **Student:** Self-service registration, GitHub connection, repository assessment, assessment history, recruiter profile visibility control, and optional institution membership. Students do not require administrator approval.
- **Recruiter:** Registration requires email verification and administrator approval; publish job openings, match candidates who made profiles public, and save candidates.
- **College / TPO:** Registration requires email verification and administrator approval; create an institution workspace, share an invite code, and view voluntarily joined students.
- **Platform administrator:** `/admin` is restricted to email addresses in `PLATFORM_ADMIN_EMAILS`; approve or reject pending Recruiter and College / TPO accounts and manage account suspension.

Email verification confirms mailbox ownership. It does not independently prove organizational affiliation. Organization details and email-domain mismatches may require manual administrator review.

Suspended accounts are blocked from protected platform operations until an administrator reactivates them.

## Student privacy and sharing controls

DSC keeps two independent student visibility settings:

- **Recruiter profile visibility (`is_profile_public`):** Controls whether approved recruiters can discover the student's public profile and eligible assessment summaries.
- **Institution assessment sharing (`is_analysis_public`):** Controls whether the joined institution's approved College / TPO administrators can access the student's repository assessment summaries.

Joining an institution does not automatically enable assessment sharing. Students can change this preference independently. Turning it off prevents institution administrators from accessing assessment data through the protected assessment policy. Leaving an institution resets the institution-sharing preference.

Student shortlisting by an institution is independent of assessment-sharing preference.

## Important scoring and matching limitations

- Gemini readiness and job-fit scores are advisory estimates, not certifications or automatic hiring decisions.
- Repository analysis inspects metadata, README text, and a limited number of source files. Very large repositories may not have every file inspected.
- The application does not claim tests passed or code executed unless repository evidence establishes that.
- Recruiter candidate matching uses up to 40 public student profiles per run. Private profiles are excluded.
- College analytics should include assessment information only from students who have enabled institution assessment sharing.

## Security notes

- Keep all server-side secrets private. Never prefix server-only secrets with `NEXT_PUBLIC_`.
- `SUPABASE_SECRET_KEY` bypasses RLS and must only be used in protected server-side code.
- GitHub user access and refresh tokens are encrypted before storage.
- Student email addresses are stored separately from recruiter-visible profiles.
- `.gitignore` excludes `.env*` (except `.env.example`), `.pem`, `.key`, `node_modules`, and build output.
- RLS policies enforce account approval, suspension restrictions, and student-controlled assessment sharing.
- Before public launch, configure production callback URLs, email delivery, backups, monitoring, rate limiting, and complete a security review.

## Troubleshooting

- **Supabase configuration missing:** Check `.env.local` and restart the development server after editing.
- **Database table not found:** Verify that the required migrations were applied in order on a fresh database.
- **Email confirmation not arriving:** Check Supabase Auth email settings and spam.
- **GitHub OAuth callback mismatch:** Verify the user authorization callback URL.
- **GitHub installation callback mismatch:** Verify the separate setup URL.
- **No repositories listed:** Revisit GitHub installation access from the student dashboard.
- **Gemini request fails:** Check the API key, configured model, and remaining quota.
- **Admin approval page redirects away:** Verify `PLATFORM_ADMIN_EMAILS` and restart Next.js.

## Validation

Run these commands after installing dependencies and applying the required code and database changes:

```powershell
npm run typecheck
npm run lint
npm run build
```

Also verify authentication, role-based access, student sharing preferences, institution membership, recruiter visibility, and administrator suspension/reactivation workflows before deployment.


## Project Documentation

The following documents describe the project's development,
security, licensing, and collaboration policies.

- [License](LICENSE) — Proprietary software. All Rights Reserved.
- [Contributing Guidelines](CONTRIBUTING.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)

Additional repository configuration:

- `.gitignore` — Excludes sensitive and generated files.
- `.gitattributes` — Maintains consistent Git file handling.
- `.editorconfig` — Maintains consistent editor settings.
