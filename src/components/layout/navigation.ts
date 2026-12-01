import { Building2, FileUp, Palette, UserCog } from "lucide-react";

/**
 * Main navigation. Items for later phases (I dag, Pipeline) are added
 * here when they are built.
 */
export const navItems = [
  { href: "/kunder", label: "Kunder", icon: Building2 },
  { href: "/import", label: "Import", icon: FileUp, desktopOnly: true },
  { href: "/konto", label: "Min konto", icon: UserCog },
  { href: "/styleguide", label: "Stilguide", icon: Palette, adminOnly: true },
] as const;
