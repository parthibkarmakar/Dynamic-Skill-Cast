import AuthPanel from "@/components/AuthPanel";
import LoginForm from "@/components/LoginForm";
export default function LoginPage() {
  return (
    <AuthPanel
      title="Welcome back."
      description="Sign in to continue building and understanding technical capability."
    >
      <LoginForm />
    </AuthPanel>
  );
}
