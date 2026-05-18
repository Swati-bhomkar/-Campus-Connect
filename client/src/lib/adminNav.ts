import { BarChart3, LayoutDashboard, Newspaper, Settings, Users } from "lucide-react";

export const ADMIN_NAV = [
  { title: "Overview", url: "/admin", icon: LayoutDashboard },
  { title: "Users", url: "/admin/users", icon: Users },
  { title: "Posts", url: "/admin/posts", icon: Newspaper },
  { title: "Analytics", url: "/admin/analytics", icon: BarChart3 },
  { title: "Settings", url: "/admin/settings", icon: Settings },
];
