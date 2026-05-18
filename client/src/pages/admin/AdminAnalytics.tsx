import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { ADMIN_NAV } from "@/lib/adminNav";
import { getAdminAnalytics } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { renderAvatar } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

interface ReferralTrend {
  month: string;
  sent: number;
  accepted: number;
}

interface CompanyDistribution {
  company: string;
  count: number;
}

interface SkillGap {
  skill: string;
  demand: number;
  supply: number;
}

interface TopAlumni {
  id: string;
  name: string;
  avatar: string;
  company: string;
  domain: string;
  referrals: number;
  reputationScore: number;
}

interface AnalyticsData {
  referralTrends: ReferralTrend[];
  companyDistribution: CompanyDistribution[];
  skillGaps: SkillGap[];
  topAlumni: TopAlumni[];
}

const PIE_COLORS = ["hsl(220, 60%, 20%)", "hsl(215, 40%, 40%)", "hsl(210, 30%, 55%)", "hsl(205, 25%, 65%)", "hsl(200, 20%, 75%)", "hsl(195, 15%, 80%)", "hsl(190, 10%, 85%)", "hsl(185, 10%, 90%)"];

const emptyAnalytics: AnalyticsData = {
  referralTrends: [],
  companyDistribution: [],
  skillGaps: [],
  topAlumni: [],
};

const clampPercent = (value: number) =>
  Math.max(0, Math.min(100, Number(value) || 0));

export default function AdminAnalytics() {
  const { currentUser } = useAuth();
  const [analytics, setAnalytics] = useState<AnalyticsData>(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchAnalytics = async (showLoading: boolean) => {
      if (showLoading) {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await getAdminAnalytics();
        if (!cancelled) {
          setAnalytics({
            referralTrends: Array.isArray(data?.referralTrends) ? data.referralTrends : [],
            companyDistribution: Array.isArray(data?.companyDistribution) ? data.companyDistribution : [],
            skillGaps: Array.isArray(data?.skillGaps) ? data.skillGaps : [],
            topAlumni: Array.isArray(data?.topAlumni) ? data.topAlumni : [],
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load analytics");
        }
      } finally {
        if (!cancelled && showLoading) {
          setLoading(false);
        }
      }
    };

    void fetchAnalytics(true);
    const refreshInterval = window.setInterval(() => {
      void fetchAnalytics(false);
    }, 30000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshInterval);
    };
  }, []);

  const adminName = currentUser?.name || "Admin";
  const adminAvatar = currentUser?.avatar || "A";

  return (
    <DashboardLayout navItems={ADMIN_NAV} groupLabel="Admin" userName={adminName} userRole="Admin" userAvatar={adminAvatar}>
      <h2 className="text-xl font-bold text-foreground mb-1">Analytics</h2>
      <p className="text-sm text-muted-foreground mb-6">Platform insights and trends</p>

      {error && (
        <p className="mb-4 rounded-lg bg-secondary/50 p-4 text-sm text-destructive">{error}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2 mb-6">
        <div className="rounded-lg border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Referral Trends (6 months)</h3>
          {loading ? (
            <p className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">Loading referral trends...</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={analytics.referralTrends}>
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
          <h3 className="text-sm font-semibold text-foreground mb-4">Alumni by Company</h3>
          {loading ? (
            <p className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">Loading company distribution...</p>
          ) : analytics.companyDistribution.length === 0 ? (
            <p className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">No company data available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={analytics.companyDistribution} dataKey="count" nameKey="company" cx="50%" cy="50%" outerRadius={80} label={({ company }) => company}>
                  {analytics.companyDistribution.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Skill Gap Analysis</h3>
          <div className="space-y-4">
            {loading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Loading skill gaps...</p>
            ) : analytics.skillGaps.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No skill data available.</p>
            ) : (
              analytics.skillGaps.map(sg => {
                const demand = clampPercent(sg.demand);
                const supply = clampPercent(sg.supply);

                return (
                  <div key={sg.skill}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-foreground font-medium">{sg.skill}</span>
                      <span className="text-xs text-muted-foreground">Demand {demand}% / Supply {supply}%</span>
                    </div>
                    <div className="flex gap-1 h-2">
                      <div className="rounded-full bg-primary" style={{ width: `${demand}%` }} />
                      <div className="rounded-full bg-border" style={{ width: `${100 - demand}%` }} />
                    </div>
                    <div className="flex gap-1 h-2 mt-1">
                      <div className="rounded-full" style={{ width: `${supply}%`, background: "hsl(152, 60%, 36%)" }} />
                      <div className="rounded-full bg-border" style={{ width: `${100 - supply}%` }} />
                    </div>
                  </div>
                );
              })
            )}
            <div className="flex gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" /> Industry Demand</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: "hsl(152, 60%, 36%)" }} /> Student Supply</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-4">Most Helpful Alumni</h3>
          <div className="space-y-3">
            {loading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Loading alumni leaderboard...</p>
            ) : analytics.topAlumni.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No alumni data available.</p>
            ) : (
              analytics.topAlumni.map((a, i) => (
                <div key={a.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-secondary/50">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">{i + 1}</span>
                  {renderAvatar(a.avatar, a.name, "h-8 w-8 text-xs")}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{a.name}</p>
                    <p className="text-xs text-muted-foreground">{a.company || "Unknown Company"} / {a.domain || "Unknown Domain"}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold tabular-nums text-foreground">{a.referrals}</p>
                    <p className="text-xs text-muted-foreground">referrals</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
