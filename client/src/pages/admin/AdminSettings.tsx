import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { ADMIN_NAV } from "@/lib/adminNav";
import { getAdminSettings, updateAdminSettings } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Plus, X, Save } from "lucide-react";
import { toast } from "sonner";

const normalizeDomain = (domain: string) =>
  domain.trim().toLowerCase().replace(/^@+/, "");

export default function AdminSettings() {
  const { currentUser } = useAuth();
  const [domains, setDomains] = useState<string[]>([]);
  const [newDomain, setNewDomain] = useState("");
  const [globalMaxReferrals, setGlobalMaxReferrals] = useState([5]);
  const [autoAlumni, setAutoAlumni] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      setLoading(true);

      try {
        const settings = await getAdminSettings();
        setDomains(Array.isArray(settings.allowedEmailDomains) ? settings.allowedEmailDomains : []);
        setGlobalMaxReferrals([Number(settings.globalReferralLimit) || 5]);
        setAutoAlumni(Boolean(settings.autoPromoteAlumni));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to load settings");
      } finally {
        setLoading(false);
      }
    };

    void fetchSettings();
  }, []);

  const addDomain = () => {
    const domain = normalizeDomain(newDomain);
    if (domain && !domains.includes(domain)) {
      setDomains([...domains, domain]);
      setNewDomain("");
    }
  };

  const removeDomain = (domain: string) => {
    setDomains(domains.filter(item => item !== domain));
  };

  const saveSettings = async () => {
    setSaving(true);

    try {
      const settings = await updateAdminSettings({
        allowedEmailDomains: domains,
        globalReferralLimit: globalMaxReferrals[0],
        autoPromoteAlumni: autoAlumni,
      });
      setDomains(settings.allowedEmailDomains);
      setGlobalMaxReferrals([settings.globalReferralLimit]);
      setAutoAlumni(settings.autoPromoteAlumni);
      toast.success("Settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const adminName = currentUser?.name || "Admin";
  const adminAvatar = currentUser?.avatar || "A";

  return (
    <DashboardLayout navItems={ADMIN_NAV} groupLabel="Admin" userName={adminName} userRole="Admin" userAvatar={adminAvatar}>
      <div className="max-w-2xl mx-auto">
        <h2 className="text-xl font-bold text-foreground mb-1">System Settings</h2>
        <p className="text-sm text-muted-foreground mb-6">Configure platform rules and constraints</p>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Allowed Email Domains</CardTitle>
              <CardDescription>Only users with these email domains can register</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading domains...</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {domains.map(d => (
                    <Badge key={d} variant="secondary" className="gap-1 pr-1">
                      @{d}
                      <button onClick={() => removeDomain(d)} className="ml-1 rounded-full hover:bg-foreground/10 p-0.5" disabled={saving}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  {domains.length === 0 && <p className="text-sm text-muted-foreground">No domains configured.</p>}
                </div>
              )}
              <div className="flex gap-2">
                <Input value={newDomain} onChange={e => setNewDomain(e.target.value)} placeholder="e.g. university.ac.in" onKeyDown={e => e.key === "Enter" && addDomain()} disabled={loading || saving} />
                <Button variant="outline" size="icon" onClick={addDomain} disabled={loading || saving}><Plus className="h-4 w-4" /></Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Referral Limits</CardTitle>
              <CardDescription>System-wide hard caps that override individual settings</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Global Max Referrals Per Alumni Per Month</Label>
                  <span className="text-sm font-bold tabular-nums text-foreground">{loading ? "..." : globalMaxReferrals[0]}</span>
                </div>
                <Slider value={globalMaxReferrals} onValueChange={setGlobalMaxReferrals} min={1} max={30} step={1} disabled={loading || saving} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Role Management</CardTitle>
              <CardDescription>Automatic role transitions</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">Auto-promote to Alumni</p>
                  <p className="text-sm text-muted-foreground">Automatically upgrade Student to Alumni when pass-out year is crossed</p>
                </div>
                <Switch checked={autoAlumni} onCheckedChange={setAutoAlumni} disabled={loading || saving} />
              </div>
            </CardContent>
          </Card>

          <Button className="w-full" onClick={saveSettings} disabled={loading || saving || domains.length === 0}>
            <Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </div>
    </DashboardLayout>
  );
}
