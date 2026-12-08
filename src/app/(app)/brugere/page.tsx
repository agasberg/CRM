import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card, SectionTitle } from "@/components/ui/Card";
import { LoadingBlock } from "@/components/ui/Loading";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { InviteUser } from "@/components/users/InviteUser";
import { InvitationActions } from "@/components/users/InvitationActions";
import { UserActions } from "@/components/users/UserActions";
import { getCurrentUser } from "@/lib/auth";
import { listOpenInvitations, listUsersForAdmin } from "@/lib/data/users";
import { roleLabel } from "@/i18n/da";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "Brugere" };

export default function UsersPage() {
  return (
    <Suspense fallback={<><PageHeader eyebrow="Administration" title="Brugere" /><LoadingBlock /></>}>
      <Users />
    </Suspense>
  );
}

async function Users() {
  const me = await getCurrentUser();
  if (!me.isAdmin) notFound();
  const [users, invitations] = await Promise.all([listUsersForAdmin(), listOpenInvitations()]);
  const colleagues = users.filter((u) => u.is_active && u.role !== "read_only").map((u) => ({ id: u.id, full_name: u.full_name }));
  // Rendered per request, so "now" is the time of this request.
  const now = new Date().toISOString();

  return (
    <>
      <PageHeader eyebrow="Administration" title="Brugere" actions={<InviteUser />}>
        <p className="mt-3 max-w-3xl text-ink-muted">
          Invitér kolleger, skift rolle, og deaktivér brugere, der stopper. Når en sælger stopper, så brug <strong>Overdrag</strong>,
          så kunderne får en ny kundeansvarlig.
        </p>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <Card>
          <SectionTitle>Brugere ({users.filter((u) => u.is_active).length} aktive)</SectionTitle>
          <Table caption="Brugere">
            <thead>
              <tr>
                <Th>Navn</Th>
                <Th>Rolle</Th>
                <Th className="hidden md:table-cell">Sidst logget ind</Th>
                <Th className="hidden text-right lg:table-cell">Kunder</Th>
                <Th><span className="sr-only">Handlinger</span></Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <span className="font-semibold text-navy">{u.full_name}</span>
                    {u.id === me.id && <span className="text-sm text-ink-muted"> (dig)</span>}
                    <div className="text-sm break-all text-ink-muted">{u.email}</div>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={u.role === "admin" ? "navy" : u.role === "sales" ? "navyTint" : "neutral"}>{roleLabel[u.role]}</Badge>
                      {!u.is_active && <Badge tone="overdue">Deaktiveret</Badge>}
                      {u.has_two_factor && (
                        <Badge tone="ok" icon={<ShieldCheck size={14} aria-hidden />}>2-trin</Badge>
                      )}
                    </div>
                  </Td>
                  <Td className="hidden md:table-cell">{u.last_sign_in_at ? formatDateTime(u.last_sign_in_at) : <span className="text-ink-muted">Aldrig</span>}</Td>
                  <Td className="hidden text-right tabular lg:table-cell">{formatNumber(u.customer_count)}</Td>
                  <Td><UserActions user={u} colleagues={colleagues} isMe={u.id === me.id} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card>
          <SectionTitle>Åbne invitationer ({invitations.length})</SectionTitle>
          {invitations.length === 0 ? (
            <p className="text-ink-muted">Ingen åbne invitationer.</p>
          ) : (
            <Table caption="Åbne invitationer">
              <thead>
                <tr><Th>Navn</Th><Th>Rolle</Th><Th className="hidden md:table-cell">Linket virker til</Th><Th><span className="sr-only">Handlinger</span></Th></tr>
              </thead>
              <tbody>
                {invitations.map((i) => {
                  const expired = i.expires_at < now;
                  return (
                    <Tr key={i.id}>
                      <Td>
                        <span className="font-semibold">{i.full_name}</span>
                        <div className="text-sm break-all text-ink-muted">{i.email}</div>
                      </Td>
                      <Td><Badge tone="neutral">{roleLabel[i.role]}</Badge></Td>
                      <Td className="hidden md:table-cell">
                        {expired ? <Badge tone="overdue">Udløbet</Badge> : formatDate(i.expires_at.slice(0, 10))}
                      </Td>
                      <Td><InvitationActions id={i.id} email={i.email} name={i.full_name} /></Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <p className="mt-3 text-sm text-ink-muted">
            Et link kan kun bruges én gang og kun til den e-mail, det er lavet til. Det virker i 14 dage.
          </p>
        </Card>
      </div>
    </>
  );
}
