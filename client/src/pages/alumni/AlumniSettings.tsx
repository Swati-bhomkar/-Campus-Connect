import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { useAuth } from "@/context/AuthContext";
import { updateReferralSettings } from "@/lib/api";
import { formatName } from "@/lib/utils";
import { LayoutDashboard, Search, Users, FileText, Newspaper, PlusCircle, User, Settings, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";

const NAV = [
  { title: "Overview", url: "/alumni", icon: LayoutDashboard },
  { title: "Discovery", url: "/alumni/discovery", icon: Search },
  { title: "Incoming Requests", url: "/alumni/requests", icon: FileText },
  { title: "Connections", url: "/alumni/connections", icon: Users },
  { title: "My Posts", url: "/alumni/posts", icon: Newspaper },
  { title: "Create Post", url: "/alumni/create-post", icon: PlusCircle },
  { title: "Referral Settings", url: "/alumni/settings", icon: Settings },
  { title: "My Profile", url: "/alumni/profile", icon: User },
];

export default function AlumniSettings() {
  const { currentUser, loading, refreshUser, updateCurrentUser } = useAuth();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [maxReferrals, setMaxReferrals] = useState<number[] | null>(null);
  const [maxResumes, setMaxResumes] = useState<number[] | null>(null);
  const [autoRejectLowATS, setAutoRejectLowATS] = useState<boolean | null>(null);
  const [minimumATSScore, setMinimumATSScore] = useState<number[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    const acceptingReferralRequests =
      currentUser.acceptingReferralRequests ?? currentUser.availableForReferrals ?? true;
    setAvailable(acceptingReferralRequests);
    setMaxReferrals([currentUser.maxReferralsPerMonth || 5]);
    setMaxResumes([currentUser.maxResumesPerDay || 3]);
    setAutoRejectLowATS(Boolean(currentUser.autoRejectLowATS));
    setMinimumATSScore([currentUser.minimumATSScore || 60]);
  }, [currentUser]);

  const syncReferralSettings = (updatedUser: any) => {
    updateCurrentUser(updatedUser);
    setAvailable(updatedUser.acceptingReferralRequests ?? updatedUser.availableForReferrals ?? true);
    setMaxReferrals([updatedUser.maxReferralsPerMonth || 5]);
    setMaxResumes([updatedUser.maxResumesPerDay || 3]);
    setAutoRejectLowATS(Boolean(updatedUser.autoRejectLowATS));
    setMinimumATSScore([updatedUser.minimumATSScore || 60]);
  };

  const handleSave = async () => {
    if (available === null || !maxReferrals || !maxResumes || autoRejectLowATS === null || !minimumATSScore) return;

    setSaving(true);
    try {
      const updatedUser = await updateReferralSettings({
        acceptingReferralRequests: available,
        maxReferralsPerMonth: maxReferrals[0],
        maxResumesPerDay: maxResumes[0],
        autoRejectLowATS,
        minimumATSScore: minimumATSScore[0],
      });
      syncReferralSettings(updatedUser);
      await refreshUser();
      toast.success("Referral settings saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save referral settings");
    } finally {
      setSaving(false);
    }
  };

  const handleAvailabilityChange = async (nextAvailable: boolean) => {
    if (!maxReferrals || !maxResumes || autoRejectLowATS === null || !minimumATSScore || saving) return;

    const previousAvailable = available;
    setAvailable(nextAvailable);
    setSaving(true);

    try {
      const updatedUser = await updateReferralSettings({
        acceptingReferralRequests: nextAvailable,
        maxReferralsPerMonth: maxReferrals[0],
        maxResumesPerDay: maxResumes[0],
        autoRejectLowATS,
        minimumATSScore: minimumATSScore[0],
      });
      syncReferralSettings(updatedUser);
      await refreshUser();
      toast.success("Referral availability updated");
    } catch (error) {
      setAvailable(previousAvailable);
      toast.error(error instanceof Error ? error.message : "Failed to update referral availability");
    } finally {
      setSaving(false);
    }
  };

  const handleMaxReferralsCommit = async (nextMaxReferrals: number[]) => {
    if (available === null || !maxResumes || autoRejectLowATS === null || !minimumATSScore || !nextMaxReferrals.length || saving) return;

    const previousMaxReferrals = maxReferrals;
    setMaxReferrals(nextMaxReferrals);
    setSaving(true);

    try {
      const updatedUser = await updateReferralSettings({
        acceptingReferralRequests: available,
        maxReferralsPerMonth: nextMaxReferrals[0],
        maxResumesPerDay: maxResumes[0],
        autoRejectLowATS,
        minimumATSScore: minimumATSScore[0],
      });
      syncReferralSettings(updatedUser);
      await refreshUser();
      toast.success("Monthly referral limit updated");
    } catch (error) {
      setMaxReferrals(previousMaxReferrals);
      toast.error(error instanceof Error ? error.message : "Failed to update monthly referral limit");
    } finally {
      setSaving(false);
    }
  };

  const handleMaxResumesCommit = async (nextMaxResumes: number[]) => {
    if (available === null || !maxReferrals || autoRejectLowATS === null || !minimumATSScore || !nextMaxResumes.length || saving) return;

    const previousMaxResumes = maxResumes;
    setMaxResumes(nextMaxResumes);
    setSaving(true);

    try {
      const updatedUser = await updateReferralSettings({
        acceptingReferralRequests: available,
        maxReferralsPerMonth: maxReferrals[0],
        maxResumesPerDay: nextMaxResumes[0],
        autoRejectLowATS,
        minimumATSScore: minimumATSScore[0],
      });
      syncReferralSettings(updatedUser);
      await refreshUser();
      toast.success("Daily resume review limit updated");
    } catch (error) {
      setMaxResumes(previousMaxResumes);
      toast.error(error instanceof Error ? error.message : "Failed to update daily resume review limit");
    } finally {
      setSaving(false);
    }
  };

  const handleMinimumATSInputChange = (value: string) => {
    const numericValue = Math.min(100, Math.max(1, Number(value) || 1));
    setMinimumATSScore([numericValue]);
  };

  const settingsReady =
    available !== null &&
    maxReferrals !== null &&
    maxResumes !== null &&
    autoRejectLowATS !== null &&
    minimumATSScore !== null;

  if (loading || !currentUser || !settingsReady) {
    return null;
  }

  const displayName = formatName(currentUser.name);
  const displayUser = { ...currentUser, name: displayName };

  return (
    <DashboardLayout navItems={NAV} groupLabel="Alumni" userName={displayName} userRole="Alumni" userAvatar={currentUser.avatar} currentUser={displayUser}>
      <div className="max-w-2xl mx-auto">
        <h2 className="text-xl font-bold text-foreground mb-1">Referral Settings</h2>
        <p className="text-sm text-muted-foreground mb-6">Control your referral availability and limits</p>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Availability</CardTitle>
              <CardDescription>Toggle whether you're accepting referral requests</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">Accept Referral Requests</p>
                  <p className="text-sm text-muted-foreground">{available ? "You're visible to students seeking referrals" : "Students cannot send you referral requests"}</p>
                </div>
                <Switch checked={available} onCheckedChange={handleAvailabilityChange} disabled={saving} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Rate Limits</CardTitle>
              <CardDescription>Prevent spam by setting hard caps</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Max Referrals Per Month</Label>
                  <span className="text-sm font-bold tabular-nums text-foreground">{maxReferrals[0]}</span>
                </div>
                <Slider
                  value={maxReferrals}
                  onValueChange={setMaxReferrals}
                  onValueCommit={handleMaxReferralsCommit}
                  min={1}
                  max={20}
                  step={1}
                  disabled={saving}
                />
                <p className="text-xs text-muted-foreground">System enforced — no one can bypass this limit</p>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Max Resume Reviews Per Day</Label>
                  <span className="text-sm font-bold tabular-nums text-foreground">{maxResumes[0]}</span>
                </div>
                <Slider
                  value={maxResumes}
                  onValueChange={setMaxResumes}
                  onValueCommit={handleMaxResumesCommit}
                  min={1}
                  max={10}
                  step={1}
                  disabled={saving}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Auto ATS Rejection</CardTitle>
              <CardDescription>Automatically reject requests that score below your minimum ATS threshold</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">Auto Reject Low ATS Scores</p>
                  <p className="text-sm text-muted-foreground">
                    {autoRejectLowATS ? "Low scoring requests are rejected immediately" : "Requests stay pending until you run ATS manually"}
                  </p>
                </div>
                <Switch checked={autoRejectLowATS} onCheckedChange={setAutoRejectLowATS} disabled={saving} />
              </div>

              {autoRejectLowATS && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="minimumATSScore">Minimum ATS Score</Label>
                    <Input
                      id="minimumATSScore"
                      className="h-9 w-20 text-right tabular-nums"
                      type="number"
                      min={1}
                      max={100}
                      value={minimumATSScore[0]}
                      onChange={(event) => handleMinimumATSInputChange(event.target.value)}
                      disabled={saving}
                    />
                  </div>
                  <Slider
                    value={minimumATSScore}
                    onValueChange={setMinimumATSScore}
                    min={1}
                    max={100}
                    step={1}
                    disabled={saving}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          <Button className="w-full" onClick={handleSave} disabled={saving || !settingsReady}>
            {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
