import { Building2, FileUp, Home, Palette, Settings, UserCog } from "lucide-react";

/**
 * Main navigation. Items for later phases (Pipeline) are added
 * here when they are built.
 */
export const navItems = [
  { href: "/i-dag", label: "I dag", icon: Home },
  { href: "/kunder", label: "Kunder", icon: Building2 },
  { href: "/import", label: "Import", icon: FileUp, desktopOnly: true },
  { href: "/konto", label: "Min konto", icon: UserCog },
  { href: "/indstillinger", label: "Indstillinger", icon: Settings, adminOnly: true },
  { href: "/styleguide", label: "Stilguide", icon: Palette, adminOnly: true },
] as const;
