import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Notice";

export default function CustomerNotFound() {
  return (
    <EmptyState title="Kunden findes ikke" action={<ButtonLink href="/kunder">Til kundeoversigten</ButtonLink>}>
      Kunden kan være slettet, eller linket er forkert.
    </EmptyState>
  );
}
