import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Checks the caller's own admin role row through their RLS-scoped client before any privileged read. */
async function assertAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Acesso restrito a administradores.");
}

export interface AdminUser {
  id: string;
  email: string | null;
  provider: string;
  createdAt: string;
  lastSignIn: string | null;
  assets: number;
  alerts: number;
  plan: string;
}

export interface AdminOverview {
  users: AdminUser[];
  totals: { users: number; newLast30: number; activeLast7: number; assets: number; alerts: number };
  market: { funds: number; updatedAt: string | null };
  quotesConfigured: boolean;
  logs: { id: string; source: string; ok: boolean; rows: number | null; message: string | null; created_at: string }[];
}

export const getAdminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOverview> => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [usersRes, assetsRes, alertsRes, marketRes, logsRes] = await Promise.all([
      supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 500 }),
      supabaseAdmin.from("assets").select("user_id"),
      supabaseAdmin.from("price_alerts").select("user_id"),
      supabaseAdmin.from("fii_market").select("updated_at", { count: "exact" }).order("updated_at", { ascending: false }).limit(1),
      context.supabase.from("sync_log").select("*").order("created_at", { ascending: false }).limit(40),
    ]);
    if (usersRes.error) throw new Error("Não foi possível listar os usuários.");

    const countBy = (rows: { user_id: string }[] | null) => {
      const m = new Map<string, number>();
      for (const r of rows ?? []) m.set(r.user_id, (m.get(r.user_id) ?? 0) + 1);
      return m;
    };
    const assets = countBy(assetsRes.data);
    const alerts = countBy(alertsRes.data);
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;

    const users: AdminUser[] = usersRes.data.users
      .map((u) => ({
        id: u.id,
        email: u.email ?? null,
        provider: String(u.app_metadata?.provider ?? "email"),
        createdAt: u.created_at,
        lastSignIn: u.last_sign_in_at ?? null,
        assets: assets.get(u.id) ?? 0,
        alerts: alerts.get(u.id) ?? 0,
        plan: "Grátis",
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      users,
      totals: {
        users: users.length,
        newLast30: users.filter((u) => now - new Date(u.createdAt).getTime() < 30 * day).length,
        activeLast7: users.filter((u) => u.lastSignIn && now - new Date(u.lastSignIn).getTime() < 7 * day).length,
        assets: assetsRes.data?.length ?? 0,
        alerts: alertsRes.data?.length ?? 0,
      },
      market: { funds: marketRes.count ?? 0, updatedAt: marketRes.data?.[0]?.updated_at ?? null },
      quotesConfigured: Boolean(process.env["BRAPI_TOKEN"]),
      logs: logsRes.data ?? [],
    };
  });

/** Forces a market indicators refresh now, ignoring the cache window. */
export const refreshMarketNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ funds: number; updatedAt: string }> => {
    await assertAdmin(context.supabase, context.userId);
    const { refreshMarket } = await import("./market.server");
    try {
      const r = await refreshMarket();
      return { funds: r.rows.length, updatedAt: r.updatedAt };
    } catch (e) {
      throw new Error(`A atualização falhou: ${e instanceof Error ? e.message : "erro desconhecido"}`);
    }
  });
