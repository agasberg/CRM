import { LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { roleLabel } from "@/i18n/da";
import { signOut } from "@/app/login/actions";

/** Logged-in user's name and a log-out button. */
export async function UserMenu({ compact = false }: { compact?: boolean }) {
  const user = await getCurrentUser();
  return (
    <div className={compact ? "flex items-center text-on-navy" : "flex flex-col gap-2 text-on-navy"}>
      {!compact && (
        <div className="min-w-0 px-3">
          <p className="font-semibold break-words">{user.fullName}</p>
          {/* Roles are hidden in v1 for a single admin; shown only when relevant. */}
          {user.role !== "admin" && <p className="text-sm text-on-navy-muted">{roleLabel[user.role]}</p>}
        </div>
      )}
      <form action={signOut}>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-on-navy-muted hover:bg-navy-deep hover:text-on-navy"
        >
          <LogOut size={18} aria-hidden />
          <span className={compact ? "sr-only" : ""}>Log ud</span>
        </button>
      </form>
    </div>
  );
}
