import { BarChart3, Building2, FileUp, History, Home, KanbanSquare, Palette, Settings, Trash2, UserCog, Users } from "lucide-react";

/**
 * Main navigation.
 * here when they are built.
 */
export const navItems = [
  { href: "/i-dag", label: "I dag", icon: Home },
  { href: "/kunder", label: "Kunder", icon: Building2 },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/rapporter", label: "Rapporter", icon: BarChart3, desktopOnly: true },
  { href: "/import", label: "Import", icon: FileUp, desktopOnly: true },
  { href: "/konto", label: "Min konto", icon: UserCog },
  { href: "/brugere", label: "Brugere", icon: Users, adminOnly: true },
  { href: "/indstillinger", label: "Indstillinger", icon: Settings, adminOnly: true },
  { href: "/papirkurv", label: "Papirkurv", icon: Trash2, adminOnly: true },
  { href: "/aendringslog", label: "Ændringslog", icon: History, adminOnly: true },
  { href: "/styleguide", label: "Stilguide", icon: Palette, adminOnly: true },
] as const;
