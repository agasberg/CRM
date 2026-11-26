import { Building2, Palette, UserCog } from "lucide-react";

/**
 * Main navigation. Items for later phases (I dag, Pipeline, Import) are added
 * here when they are built.
 */
export const navItems = [
  { href: "/kunder", label: "Kunder", icon: Building2 },
  { href: "/konto", label: "Min konto", icon: UserCog },
  { href: "/styleguide", label: "Stilguide", icon: Palette, adminOnly: true },
] as const;
