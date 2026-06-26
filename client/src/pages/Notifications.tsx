import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { getNotifications, markAllNotificationsRead, acceptConnection, rejectConnection, getUserById } from "@/lib/api";
import { LayoutDashboard, Search, Users, FileText, Newspaper, PlusCircle, User as UserIcon, Bell, ExternalLink, Settings } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn, formatName, renderAvatar } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import type { User } from "@/lib/mock-data";
import { useAuth } from "@/context/AuthContext";
import { ADMIN_NAV } from "@/lib/adminNav";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  isRead?: boolean;
  createdAt: string;
  relatedPostId?: string;
  connectionId?: string;
  connectionStatus?: "pending" | "accepted" | "rejected" | null;
  linkTo?: string | null;
}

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

const typeConfig: Record<string, { cls: string }> = {
  connection_request: { cls: "bg-blue-50 text-blue-700 border-blue-200" },
  connection_accepted: { cls: "bg-green-50 text-green-700 border-green-200" },
  connection_rejected: { cls: "bg-red-50 text-red-700 border-red-200" },
  referral_update: { cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  referral_rejected: { cls: "bg-red-50 text-red-700 border-red-200" },
  admin_notice: { cls: "bg-amber-50 text-amber-700 border-amber-200" },
  post_relevant: { cls: "bg-purple-50 text-purple-700 border-purple-200" },
  post_flagged: { cls: "bg-red-50 text-red-700 border-red-200" },
};

export default function Notifications() {
  const navigate = useNavigate();
  const { currentUser, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingActions, setProcessingActions] = useState<Set<string>>(new Set());
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [profileCache, setProfileCache] = useState<Record<string, User>>({});
  const { toast } = useToast();

  useEffect(() => {
    if (authLoading || !currentUser) return;

    const fetchNotifications = async () => {
      try {
        const notificationsData = await getNotifications();
        setNotifications(notificationsData);

        // Auto-mark all notifications as read when page loads
        if (notificationsData.length > 0) {
          await markAllNotificationsRead();
          // Update local state to reflect read status
          setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        }
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to load notifications",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchNotifications();
  }, [authLoading, currentUser, toast]);

  const unreadCount = notifications.filter(n => !n.read).length;
  const selectedProfile = selectedProfileId ? profileCache[selectedProfileId] : null;

  const getSenderId = (notification: Notification) => {
    const match = notification.linkTo?.match(/\/profile\/([^/]+)/);
    return match?.[1] || null;
  };

  const handleViewProfile = async (notification: Notification) => {
    const senderId = getSenderId(notification);

    if (!senderId) {
      toast({
        title: "Profile unavailable",
        description: "This notification does not include sender profile details.",
        variant: "destructive",
      });
      return;
    }

    setSelectedProfileId(senderId);
    setProfileDialogOpen(true);

    if (profileCache[senderId]) return;

    setProfileLoading(true);
    try {
      const user = await getUserById(senderId);
      setProfileCache(prev => ({ ...prev, [senderId]: user }));
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load profile preview",
        variant: "destructive",
      });
    } finally {
      setProfileLoading(false);
    }
  };

  const handleAcceptConnection = async (notification: Notification) => {
    if (!notification.connectionId || notification.connectionStatus !== "pending") return;

    setProcessingActions(prev => new Set(prev).add(notification.id));

    try {
      const result = await acceptConnection(notification.connectionId);
      const nextStatus = result.connection?.status || "accepted";
      toast({
        title: "Connection Accepted",
        description: result.alreadyHandled ? result.message : "You are now connected!",
      });
      setNotifications(prev => prev.map(n =>
        n.id === notification.id ? { ...n, connectionStatus: nextStatus, title: "Connection Accepted", message: "You accepted this connection request" } : n
      ));
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to accept connection",
        variant: "destructive",
      });
    } finally {
      setProcessingActions(prev => {
        const newSet = new Set(prev);
        newSet.delete(notification.id);
        return newSet;
      });
    }
  };

  const handleRejectConnection = async (notification: Notification) => {
    if (!notification.connectionId || notification.connectionStatus !== "pending") return;

    setProcessingActions(prev => new Set(prev).add(notification.id));

    try {
      const result = await rejectConnection(notification.connectionId);
      const nextStatus = result.connection?.status || "rejected";
      toast({
        title: "Connection Rejected",
        description: result.alreadyHandled ? result.message : "Connection request rejected",
      });
      setNotifications(prev => prev.map(n =>
        n.id === notification.id ? { ...n, connectionStatus: nextStatus, title: "Connection Rejected", message: "You rejected this connection request" } : n
      ));
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to reject connection",
        variant: "destructive",
      });
    } finally {
      setProcessingActions(prev => {
        const newSet = new Set(prev);
        newSet.delete(notification.id);
        return newSet;
      });
    }
  };

  if (authLoading || loading || !currentUser) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  const isAdmin = currentUser.role === "admin";

  return (
    <DashboardLayout
      navItems={isAdmin ? ADMIN_NAV : currentUser.role === "alumni" ? ALUMNI_NAV : STUDENT_NAV}
      groupLabel={isAdmin ? "Admin" : currentUser.role === "alumni" ? "Alumni" : "Student"}
      userName={formatName(currentUser.name)}
      userRole={isAdmin ? "Admin" : currentUser.role === "alumni" ? "Alumni" : "Student"}
      userAvatar={currentUser.avatar}
      currentUser={currentUser}
    >
      <div className="mb-6">
        <h2 className="text-xl font-bold text-foreground">Notifications</h2>
        <p className="text-sm text-muted-foreground">{unreadCount} unread</p>
      </div>

      <div className="max-w-2xl space-y-3">
        {notifications.map(n => (
          <div key={n.id} className={cn("flex items-start gap-3 rounded-lg border p-4", !n.read && "bg-secondary/30")}>
            <Bell className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-foreground">{n.title}</p>
                <Badge variant="outline" className={cn("text-xs capitalize", typeConfig[n.type]?.cls)}>{n.type.replace("_", " ")}</Badge>
                {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">{n.message}</p>
              <p className="text-xs text-muted-foreground mt-1">{new Date(n.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
              {n.type === "connection_request" && n.connectionId && n.connectionStatus === "pending" && (
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleViewProfile(n)}
                    disabled={processingActions.has(n.id)}
                  >
                    View Profile
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleAcceptConnection(n)}
                    disabled={processingActions.has(n.id)}
                  >
                    {processingActions.has(n.id) ? "Processing..." : "Accept"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRejectConnection(n)}
                    disabled={processingActions.has(n.id)}
                  >
                    {processingActions.has(n.id) ? "Processing..." : "Reject"}
                  </Button>
                </div>
              )}
              {(n.type === "referral_update" || n.type === "referral_rejected") && (
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(n.linkTo || "/alumni/requests")}
                  >
                    View Request
                  </Button>
                </div>
              )}
              {n.type === "connection_request" && n.connectionId && n.connectionStatus && n.connectionStatus !== "pending" && (
                <div className="flex gap-2 mt-3">
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs capitalize",
                      n.connectionStatus === "accepted"
                        ? "bg-green-50 text-green-700 border-green-200"
                        : "bg-red-50 text-red-700 border-red-200"
                    )}
                  >
                    {n.connectionStatus === "accepted" ? "Accepted" : "Rejected"}
                  </Badge>
                </div>
              )}
              {n.type === "post_flagged" && (
                <div className="flex gap-2 mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(currentUser.role === "alumni" ? "/alumni/posts" : "/student/posts")}
                  >
                    View My Posts
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Profile Preview</DialogTitle>
            <DialogDescription>Review this request before accepting or rejecting.</DialogDescription>
          </DialogHeader>

          {profileLoading && !selectedProfile ? (
            <p className="text-sm text-muted-foreground">Loading profile...</p>
          ) : selectedProfile ? (
            <div className="space-y-4">
              <div className="flex items-start gap-4">
                {renderAvatar(selectedProfile.avatar, selectedProfile.name, "h-14 w-14 text-base")}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-foreground">{formatName(selectedProfile.name)}</h3>
                    <Badge variant="secondary" className="capitalize">{selectedProfile.role}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{selectedProfile.domain || "Domain not provided"}</p>
                  <p className="text-sm text-muted-foreground">
                    {selectedProfile.company ? `${selectedProfile.company} · ` : ""}
                    {selectedProfile.passOutYear ? `Class of ${selectedProfile.passOutYear}` : "Batch not provided"}
                  </p>
                </div>
              </div>

              {selectedProfile.bio && (
                <p className="text-sm text-foreground">{selectedProfile.bio}</p>
              )}

              {selectedProfile.skills?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedProfile.skills.slice(0, 8).map(skill => (
                    <Badge key={skill} variant="outline">{skill}</Badge>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Profile preview is unavailable.</p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileDialogOpen(false)}>Close</Button>
            {selectedProfileId && (
              <Button onClick={() => navigate(`/profile/${selectedProfileId}`)}>
                <ExternalLink className="h-4 w-4 mr-1.5" /> Open Full Profile
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
