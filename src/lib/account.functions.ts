import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** LGPD: erase every row the user owns, then the login itself. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    for (const table of ["price_alerts", "dividends", "transactions", "assets", "user_settings"] as const) {
      const { error } = await supabase.from(table).delete().eq("user_id", userId);
      if (error) {
        console.error(`delete ${table} failed`, error);
        throw new Error("Não foi possível apagar seus dados. Tente novamente.");
      }
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      console.error("deleteUser failed", error);
      throw new Error("Seus dados foram apagados, mas o login não pôde ser removido. Tente novamente.");
    }
    return { ok: true };
  });
