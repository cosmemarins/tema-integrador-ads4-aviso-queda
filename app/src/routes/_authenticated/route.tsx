import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getSupabase } from "@/lib/external-supabase";
import { isConfigured } from "@/lib/config";
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if (!isConfigured) throw redirect({ to: "/" });
    const { data, error } = await getSupabase().auth.getUser();
    if (error || !data.user) throw redirect({ to: "/" });
    return { user: data.user };
  },
  component: Outlet,
});
