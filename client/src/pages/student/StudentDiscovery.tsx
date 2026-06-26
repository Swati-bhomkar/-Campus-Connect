import { useState, useEffect, useCallback, useMemo } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { ProfileCard } from "@/components/ProfileCard";
import { AiRecommendationTooltip } from "@/components/AiRecommendationTooltip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { searchUsers } from "@/lib/api";
import { formatName } from "@/lib/utils";
import { getTopRecommendedUsers } from "@/utils/recommendationEngine";
import type { User } from "@/lib/mock-data";
import { LayoutDashboard, Search, Users, FileText, Newspaper, PlusCircle, User as UserIcon, Settings, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const STUDENT_NAV = [
  { title: "Overview", url: "/student", icon: LayoutDashboard },
  { title: "Discovery", url: "/student/discovery", icon: Search },
  { title: "Connections", url: "/student/connections", icon: Users },
  { title: "My Referrals", url: "/student/referrals", icon: FileText },
  { title: "Posts", url: "/student/posts", icon: Newspaper },
  { title: "Create Post", url: "/student/create-post", icon: PlusCircle },
  { title: "My Profile", url: "/student/profile", icon: UserIcon },
];

const ALUMNI_NAV = [
  { title: "Overview", url: "/alumni", icon: LayoutDashboard },
  { title: "Discovery", url: "/alumni/discovery", icon: Search },
  { title: "Incoming Requests", url: "/alumni/requests", icon: FileText },
  { title: "Connections", url: "/alumni/connections", icon: Users },
  { title: "My Posts", url: "/alumni/posts", icon: Newspaper },
  { title: "Create Post", url: "/alumni/create-post", icon: PlusCircle },
  { title: "Referral Settings", url: "/alumni/settings", icon: Settings },
  { title: "My Profile", url: "/alumni/profile", icon: UserIcon },
];

export default function StudentDiscovery() {
  const { currentUser, loading: authLoading } = useAuth();
  const isAlumni = currentUser?.role === "alumni";
  const NAV = isAlumni ? ALUMNI_NAV : STUDENT_NAV;
  const roleLabel = isAlumni ? "Alumni" : "Student";

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [domains, setDomains] = useState<string[]>([]);
  const [companies, setCompanies] = useState<string[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [aiRecommendationMode, setAiRecommendationMode] = useState(false);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [domain, setDomain] = useState("all");
  const [company, setCompany] = useState("all");
  const [year, setYear] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const fetchedUsers = await searchUsers({
        search: debouncedSearch,
        role: roleFilter,
        domain,
        company,
        passOutYear: year,
        availableOnly: onlyAvailable,
      });

      setUsers(fetchedUsers);
      setDomains([...new Set(fetchedUsers.map((u: User) => u.domain).filter(Boolean))] as string[]);
      setCompanies([...new Set(fetchedUsers.filter((u: User) => u.company).map((u: User) => u.company as string))] as string[]);
      setYears(([...new Set(fetchedUsers.map((u: User) => u.passOutYear).filter(Boolean))] as number[]).sort());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch users");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, domain, company, year, roleFilter, onlyAvailable]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const recommendedUsers = useMemo(
    () => (currentUser ? getTopRecommendedUsers(currentUser as User, users, 5) : []),
    [currentUser, users],
  );
  const recommendedUserIds = useMemo(
    () => new Set(recommendedUsers.map(({ user }) => user.id)),
    [recommendedUsers],
  );
  const remainingUsers = aiRecommendationMode
    ? users.filter((user) => !recommendedUserIds.has(user.id))
    : users;

  if (authLoading || !currentUser) {
    return null;
  }

  const currentUserName = formatName(currentUser?.name || "User");
  const displayCurrentUser = currentUser ? { ...currentUser, name: currentUserName } : undefined;

  return (
    <DashboardLayout
      navItems={NAV}
      groupLabel={roleLabel}
      userName={currentUserName}
      userRole={roleLabel}
      userAvatar={currentUser?.avatar || ""}
      currentUser={displayCurrentUser}
    >
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground mb-1">Discover People</h2>
          <p className="text-sm text-muted-foreground">Find alumni and peers from your college</p>
        </div>
        <AiRecommendationTooltip>
          <Button
            type="button"
            variant={aiRecommendationMode ? "default" : "outline"}
            className="w-fit gap-2"
            onClick={() => setAiRecommendationMode(true)}
          >
            <Sparkles className="h-4 w-4" />
            Smart Recommend
          </Button>
        </AiRecommendationTooltip>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-5 rounded-lg border bg-card p-5">
          <div className="space-y-2">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Search</Label>
            <Input placeholder="Name or skill..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Role</Label>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="student">Students</SelectItem>
                <SelectItem value="alumni">Alumni</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Domain</Label>
            <Select value={domain} onValueChange={setDomain}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Domains</SelectItem>
                {domains.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Company</Label>
            <Select value={company} onValueChange={setCompany}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Companies</SelectItem>
                {companies.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pass-out Year</Label>
            <Select value={year} onValueChange={setYear}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Years</SelectItem>
                {years.map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label className="text-xs">Available for referrals only</Label>
            <Switch checked={onlyAvailable} onCheckedChange={setOnlyAvailable} />
          </div>
        </div>

        <div>
          {loading ? (
            <div className="rounded-lg border bg-card p-8 text-center">
              <p className="text-sm text-muted-foreground">Loading users...</p>
            </div>
          ) : error ? (
            <div className="rounded-lg border bg-card p-8 text-center">
              <p className="text-sm text-red-500">Error: {error}</p>
            </div>
          ) : (
            <>
              {aiRecommendationMode && recommendedUsers.length > 0 && (
                <section className="mb-8 rounded-lg border border-primary/20 bg-gradient-to-br from-primary/5 via-card to-card p-4 shadow-sm animate-in fade-in-50 slide-in-from-top-2 duration-300">
                  <div className="mb-4">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                      <Sparkles className="h-4 w-4 text-primary" />
                      AI Recommended For You
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Top matches based on skills, activity, domain, and reputation.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {recommendedUsers.map(({ user, hint }, index) => (
                      <ProfileCard
                        key={user.id}
                        user={user}
                        recommendationHint={hint}
                        aiBadgeRank={index + 1}
                        className="border-primary/20 shadow-sm"
                      />
                    ))}
                  </div>
                </section>
              )}

              <div className="mb-4">
                <h3 className="text-base font-semibold text-foreground">All People</h3>
                <p className="text-sm text-muted-foreground">
                  {remainingUsers.length} result{remainingUsers.length !== 1 ? "s" : ""} - sorted by reputation
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {remainingUsers.map(u => (
                  <ProfileCard
                    key={u.id}
                    user={u}
                  />
                ))}
              </div>
              {remainingUsers.length === 0 && (
                <div className="rounded-lg border bg-card p-8 text-center">
                  <p className="text-sm text-muted-foreground">No users match your filters. Try adjusting your search.</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
