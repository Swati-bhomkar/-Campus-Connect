import { useCallback, useEffect, useState } from "react";
import { DashboardLayout } from "@/components/DashboardLayout";
import { PostCard } from "@/components/PostCard";
import { ADMIN_NAV } from "@/lib/adminNav";
import { deleteAdminPost, getAdminPosts, toggleAdminPostFlag } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import type { Post } from "@/lib/mock-data";
import { toast } from "sonner";

export default function AdminPosts() {
  const { currentUser } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionPostId, setActionPostId] = useState<string | null>(null);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const backendPosts = await getAdminPosts();
      setPosts(backendPosts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load posts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPosts();
  }, [fetchPosts]);

  const handleDelete = async (postId: string) => {
    setActionPostId(postId);

    try {
      await deleteAdminPost(postId);
      toast.success("Post deleted.");
      await fetchPosts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete post");
    } finally {
      setActionPostId(null);
    }
  };

  const handleFlag = async (postId: string, flagged: boolean) => {
    setActionPostId(postId);

    try {
      const updatedPost = await toggleAdminPostFlag(postId, { flagged });
      toast.info(updatedPost?.flagged ? "Post flagged." : "Post unflagged.");
      await fetchPosts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update post flag");
    } finally {
      setActionPostId(null);
    }
  };

  const flaggedCount = posts.filter(p => p.flagged).length;
  const withImages = posts.filter(p => Boolean(p.imageUrl)).length;
  const adminName = currentUser?.name || "Admin";
  const adminAvatar = currentUser?.avatar || "A";

  return (
    <DashboardLayout navItems={ADMIN_NAV} groupLabel="Admin" userName={adminName} userRole="Admin" userAvatar={adminAvatar}>
      <h2 className="text-xl font-bold text-foreground mb-1">Post Management</h2>
      <p className="text-sm text-muted-foreground mb-6">Monitor and moderate all professional posts</p>

      <div className="flex gap-4 mb-6 text-sm">
        <div className="rounded-lg border bg-card px-4 py-2">
          <span className="text-muted-foreground">Total: </span>
          <span className="font-semibold text-foreground">{loading ? "..." : posts.length}</span>
        </div>
        <div className="rounded-lg border bg-card px-4 py-2">
          <span className="text-muted-foreground">With images: </span>
          <span className="font-semibold text-foreground">{loading ? "..." : withImages}</span>
        </div>
        <div className="rounded-lg border border-destructive/30 bg-card px-4 py-2">
          <span className="text-muted-foreground">Flagged: </span>
          <span className="font-semibold text-destructive">{loading ? "..." : flaggedCount}</span>
        </div>
      </div>

      <div className="max-w-2xl space-y-4">
        {loading ? (
          <p className="text-sm text-muted-foreground p-4 rounded-lg bg-secondary/50">Loading posts...</p>
        ) : error ? (
          <p className="text-sm text-destructive p-4 rounded-lg bg-secondary/50">{error}</p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-muted-foreground p-4 rounded-lg bg-secondary/50">No posts to display.</p>
        ) : (
          posts.map(p => (
            <div key={p.id} className={actionPostId === p.id ? "pointer-events-none opacity-60" : undefined}>
              <PostCard post={p} showAdminActions onDelete={handleDelete} onFlag={handleFlag} />
            </div>
          ))
        )}
      </div>
    </DashboardLayout>
  );
}
