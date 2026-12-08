import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Notice";
import { getMessages } from "@/i18n/server";

export default async function CustomerNotFound() {
  const t = (await getMessages()).card.page;
  return (
    <EmptyState title={t.notFoundTitle} action={<ButtonLink href="/kunder">{t.notFoundAction}</ButtonLink>}>
      {t.notFoundText}
    </EmptyState>
  );
}
