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
import { getFormat, getMessages } from "@/i18n/server";

export async function generateMetadata() {
  return { title: (await getMessages()).users.title };
}

export default async function UsersPage() {
  const t = (await getMessages()).users;
  return (
    <Suspense fallback={<><PageHeader eyebrow={t.eyebrow} title={t.title} /><LoadingBlock /></>}>
      <Users />
    </Suspense>
  );
}

async function Users() {
  const [me, m, f] = await Promise.all([getCurrentUser(), getMessages(), getFormat()]);
  const t = m.users;
  if (!me.isAdmin) notFound();
  const [users, invitations] = await Promise.all([listUsersForAdmin(), listOpenInvitations()]);
  const colleagues = users.filter((u) => u.is_active && u.role !== "read_only").map((u) => ({ id: u.id, full_name: u.full_name }));
  // Rendered per request, so "now" is the time of this request.
  const now = new Date().toISOString();

  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} actions={<InviteUser />}>
        <p className="mt-3 max-w-3xl text-ink-muted">
          {t.intro1}<strong>{t.introTransfer}</strong>{t.intro2}
        </p>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <Card>
          <SectionTitle>{t.usersTitle(users.filter((u) => u.is_active).length)}</SectionTitle>
          <Table caption={t.title}>
            <thead>
              <tr>
                <Th>{t.name}</Th>
                <Th>{t.role}</Th>
                <Th className="hidden md:table-cell">{t.lastSignIn}</Th>
                <Th className="hidden text-right lg:table-cell">{t.customers}</Th>
                <Th><span className="sr-only">{t.actions}</span></Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <span className="font-semibold text-navy">{u.full_name}</span>
                    {u.id === me.id && <span className="text-sm text-ink-muted">{t.you}</span>}
                    <div className="text-sm break-all text-ink-muted">{u.email}</div>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={u.role === "admin" ? "navy" : u.role === "sales" ? "navyTint" : "neutral"}>{m.labels.role[u.role]}</Badge>
                      {!u.is_active && <Badge tone="overdue">{t.deactivated}</Badge>}
                      {u.has_two_factor ? (
                        <Badge tone="ok" icon={<ShieldCheck size={14} aria-hidden />}>{t.twoFactor}</Badge>
                      ) : (
                        <Badge tone="soon">{t.twoFactorMissing}</Badge>
                      )}
                    </div>
                  </Td>
                  <Td className="hidden md:table-cell">{u.last_sign_in_at ? f.dateTime(u.last_sign_in_at) : <span className="text-ink-muted">{t.never}</span>}</Td>
                  <Td className="hidden text-right tabular lg:table-cell">{f.number(u.customer_count)}</Td>
                  <Td><UserActions user={u} colleagues={colleagues} isMe={u.id === me.id} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card>
          <SectionTitle>{t.invitationsTitle(invitations.length)}</SectionTitle>
          {invitations.length === 0 ? (
            <p className="text-ink-muted">{t.noInvitations}</p>
          ) : (
            <Table caption={t.invitationsCaption}>
              <thead>
                <tr><Th>{t.name}</Th><Th>{t.role}</Th><Th className="hidden md:table-cell">{t.validUntil}</Th><Th><span className="sr-only">{t.actions}</span></Th></tr>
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
                      <Td><Badge tone="neutral">{m.labels.role[i.role]}</Badge></Td>
                      <Td className="hidden md:table-cell">
                        {expired ? <Badge tone="overdue">{t.expired}</Badge> : f.date(i.expires_at.slice(0, 10))}
                      </Td>
                      <Td><InvitationActions id={i.id} email={i.email} name={i.full_name} /></Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          <p className="mt-3 text-sm text-ink-muted">{t.linkNote}</p>
        </Card>
      </div>
    </>
  );
}
