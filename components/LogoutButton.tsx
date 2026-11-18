"use client";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function LogoutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const logout = async () => { const supabase = createSupabaseBrowserClient(); await supabase.auth.signOut(); router.replace("/login"); router.refresh(); };
  return <button className={compact ? "logout-compact" : "button button-quiet"} onClick={logout} title="Sign out">{compact ? "↗" : "Sign out"}</button>;
}
