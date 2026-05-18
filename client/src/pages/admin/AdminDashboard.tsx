import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { StatsCard } from "@/components/StatsCard";
import { ADMIN_NAV } from "@/lib/adminNav";
import { getAdminDashboard } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { renderAvatar } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";

interface DashboardStats {
  totalUsers: number;
  totalStudents: number;
  totalAlumni: number;
  totalReferrals: number;
  acceptedReferrals: number;
  referralMonthlyGrowthPercent: number;
  pendingVerifications: number;
  flaggedUsers: number;
}

interface MonthlyReferral {
  month: string;
  sent: number;
  accepted: number;
}

interface TopAlumni {
  id: string;
  name: string;
  avatar: string;
  referrals: number;
  reputationScore: number;
}

interface AdminDashboardData {
  stats: DashboardStats;
  monthlyReferrals: MonthlyReferral[];
  topAlumni: TopAlumni[];
}

const emptyStats: DashboardStats = {
  totalUsers: 0,
  totalStudents: 0,
  totalAlumni: 0,
  totalReferrals: 0,
  acceptedReferrals: 0,
  referralMonthlyGrowthPercent: 0,
  pendingVerifications: 0,
  flaggedUsers: 0,
};

export default function AdminDashboard() {
  const { currentUser } = useAuth();
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchDashboard = async (showLoading: boolean) => {
      if (showLoading) {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await getAdminDashboard();
        if (!cancelled) {
          setDashboard({
            stats: { ...emptyStats, ...(data?.stats || {}) },
            monthlyReferrals: Array.isArray(data?.monthlyReferrals) ? data.monthlyReferrals : [],
            topAlumni: Array.isArray(data?.topAlumni) ? data.topAlumni : [],
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load dashboard");
        }
      } finally {
        if (!cancelled && showLoading) {
          setLoading(false);
        }
      }
    };

    void fetchDashboard(true);
    const refreshInterval = window.setInterval(() => {
      void fetchDashboard(false);
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshInterval);
    };
  }, []);

  const stats = dashboard?.stats || emptyStats;
  const monthlyReferrals = dashboard?.monthlyReferrals || [];
  const topAlumni = dashboard?.topAlumni || [];
  const growth = Number(stats.referralMonthlyGrowthPercent) || 0;
  const trend = useMemo(
    () => ({
      value: `${Math.abs(growth)}% this month`,
      positive: growth >= 0,
    }),
    [growth]
  );
  const adminName = currentUser?.name || "Admin";
  const adminAvatar = currentUser?.avatar || "A";

  return (
    <DashboardLayout navItems={ADMIN_NAV} groupLabel="Admin" userName={adminName} userRole="Admin" userAvatar={adminAvatar}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-foreground">Admin Dashboard</h2>
        <p className="text-sm text-muted-foreground">Platform overview and management</p>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-secondary/50 p-4 text-sm text-destructive">{error}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatsCard title="Total Users" value={loading ? "..." : stats.totalUsers} subtitle={`${stats.totalStudents} students / ${stats.totalAlumni} alumni`} />
        <StatsCard title="Total Referrals" value={loading ? "..." : stats.totalReferrals} subtitle={`${stats.acceptedReferrals} accepted`} trend={loading ? undefined : trend} />
        <StatsCard title="Pending Verifications" value={loading ? "..." : stats.pendingVerifications} subtitle="Company verifications" />
        <StatsCard title="Flagged Users" value={loading ? "..." : stats.flaggedUsers} subtitle="Requires review" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Monthly Referrals</h3>
          {loading ? (
            <p className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">Loading referrals...</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={monthlyReferrals}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" allowDecimals={false} />
                <Bar dataKey="sent" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="accepted" fill="hsl(152, 60%, 36%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
          <div className="flex gap-4 justify-center mt-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" /> Sent</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: "hsl(152, 60%, 36%)" }} /> Accepted</span>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Top Alumni (by referrals)</h3>
          <div className="space-y-3">
            {loading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Loading top alumni...</p>
            ) : topAlumni.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No alumni data available.</p>
            ) : (
              topAlumni.map((a, i) => (
                <div key={a.id} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">{i + 1}</span>
                  {renderAvatar(a.avatar, a.name, "h-8 w-8 text-xs")}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{a.name}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums text-foreground">{a.referrals}</span>
                  <span className="text-xs text-muted-foreground">Score {a.reputationScore}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
