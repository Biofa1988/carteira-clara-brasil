import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { currentUserId } from "@/lib/queries";
import { SEGMENTS } from "@/lib/fii";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function AssetDialog({
  trigger,
  ticker,
  segment,
  manualPrice,
}: {
  trigger: ReactNode;
  ticker: string;
  segment: string;
  manualPrice: number | null;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [seg, setSeg] = useState(segment);
  const [price, setPrice] = useState(manualPrice != null ? String(manualPrice) : "");

  const mutation = useMutation({
    mutationFn: async () => {
      const userId = await currentUserId();
      const p = price.trim() ? Number(price.replace(",", ".")) : null;
      if (p != null && !(p > 0)) throw new Error("Preço inválido");
      const { error } = await supabase
        .from("assets")
        .upsert({ user_id: userId, ticker, segment: seg, manual_price: p }, { onConflict: "user_id,ticker" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`${ticker} atualizado`);
      qc.invalidateQueries({ queryKey: ["assets"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{ticker}</DialogTitle>
          <DialogDescription>Segmento e preço manual (usado quando não há cotação automática).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label>Segmento</Label>
            <Select value={seg} onValueChange={setSeg}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {SEGMENTS.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="as-price">Preço manual (R$)</Label>
            <Input id="as-price" inputMode="decimal" placeholder="Opcional" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <Button variant="hero" onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
