
import Link from "next/link";

export default function AccountSuspendedPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-card-header">
          <span className="eyebrow">DYNAMIC SKILL-CAST</span>
          <h1>Account suspended</h1>
          <p>
            Your account access has been temporarily
            restricted by the platform administrator.
          </p>
        </div>

        <div className="form-error">
          You cannot access your normal dashboard or
          use platform features while your account
          is suspended.
        </div>

        <p>
          If you believe this is a mistake, please
          contact the platform administrator for
          assistance.
        </p>

        <Link href="/login" className="button button-primary">
          Return to login
        </Link>
      </section>
    </main>
  );
}
