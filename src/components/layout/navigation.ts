import { BarChart3, Building2, FileUp, History, Home, KanbanSquare, MapPin, Palette, Settings, Trash2, UserCog, Users } from "lucide-react";

/**
 * Main navigation. `key` is the name in the dictionaries (common.nav).
 */
export const navItems = [
  { href: "/i-dag", key: "today", icon: Home },
  { href: "/kunder", key: "customers", icon: Building2 },
  { href: "/kort", key: "map", icon: MapPin },
  { href: "/pipeline", key: "pipeline", icon: KanbanSquare },
  { href: "/rapporter", key: "reports", icon: BarChart3, desktopOnly: true },
  { href: "/import", key: "import", icon: FileUp, desktopOnly: true },
  { href: "/konto", key: "account", icon: UserCog },
  { href: "/brugere", key: "users", icon: Users, adminOnly: true },
  { href: "/indstillinger", key: "settings", icon: Settings, adminOnly: true },
  { href: "/papirkurv", key: "trash", icon: Trash2, adminOnly: true },
  { href: "/aendringslog", key: "auditLog", icon: History, adminOnly: true },
  { href: "/styleguide", key: "styleguide", icon: Palette, adminOnly: true },
] as const;
