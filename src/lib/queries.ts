import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const transactionsQuery = queryOptions({
  queryKey: ["transactions"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .order("trade_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const assetsQuery = queryOptions({
  queryKey: ["assets"],
  queryFn: async () => {
    const { data, error } = await supabase.from("assets").select("*").order("ticker");
    if (error) throw error;
    return data;
  },
});

export const dividendsQuery = queryOptions({
  queryKey: ["dividends"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("dividends")
      .select("*")
      .order("pay_date", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data, error } = await supabase.from("user_settings").select("*").maybeSingle();
    if (error) throw error;
    return data;
  },
});

export const alertsQuery = queryOptions({
  queryKey: ["alerts"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("price_alerts")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

/** Only drives showing the admin link; the admin page itself is verified on the server. */
export const isAdminQuery = queryOptions({
  queryKey: ["is-admin"],
  queryFn: async () => {
    const { data, error } = await supabase.from("user_roles").select("role").eq("role", "admin").maybeSingle();
    if (error) return false;
    return data != null;
  },
  staleTime: 10 * 60 * 1000,
});

export async function currentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sessão expirada. Entre novamente.");
  return data.user.id;
}
