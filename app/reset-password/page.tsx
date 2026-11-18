import AuthPanel from "@/components/AuthPanel"; import { ResetPasswordForm } from "@/components/RecoveryForms";
export default function ResetPasswordPage(){return <AuthPanel title="Choose a new password." description="Your new password must be at least eight characters long."><ResetPasswordForm/></AuthPanel>;}
