import { useState } from "react";
import { Download, Share, MoreVertical, PlusSquare } from "lucide-react";
import { toast } from "sonner";
import icon from "@/assets/trackfii-icon-256.png";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function InstallAppButton({
  label = "Baixar app",
  variant = "soft",
  size = "sm",
  iconOnly = false,
}: {
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  iconOnly?: boolean;
}) {
  const { canPrompt, installed, isIOS, install } = useInstallPrompt();
  const [open, setOpen] = useState(false);

  if (installed) return null;

  async function onClick() {
    if (canPrompt) {
      const ok = await install();
      if (ok) toast.success("TrackFii instalado na sua tela inicial!");
      return;
    }
    setOpen(true);
  }

  return (
    <>
      <Button variant={variant} size={size} onClick={onClick} aria-label={label}>
        <Download />
        {iconOnly ? <span className="hidden sm:inline">{label}</span> : label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader className="items-center text-center">
            <img src={icon} alt="Ícone do TrackFii" width={72} height={72} className="size-18 rounded-2xl shadow-glow" />
            <DialogTitle className="pt-2">Instale o TrackFii</DialogTitle>
            <DialogDescription>Tenha o app na tela inicial do celular, abrindo em tela cheia como um aplicativo.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 text-sm">
            <section className={`rounded-xl border border-border p-4 ${isIOS ? "border-primary/40 bg-primary/10" : ""}`}>
              <h3 className="font-semibold">iPhone (Safari)</h3>
              <ol className="mt-2 grid gap-2 text-muted-foreground">
                <li className="flex items-center gap-2"><Share className="size-4 text-primary" /> Toque em Compartilhar</li>
                <li className="flex items-center gap-2"><PlusSquare className="size-4 text-primary" /> Escolha “Adicionar à Tela de Início”</li>
              </ol>
            </section>
            <section className={`rounded-xl border border-border p-4 ${!isIOS ? "border-primary/40 bg-primary/10" : ""}`}>
              <h3 className="font-semibold">Android (Chrome) e computador</h3>
              <ol className="mt-2 grid gap-2 text-muted-foreground">
                <li className="flex items-center gap-2"><MoreVertical className="size-4 text-primary" /> Abra o menu do navegador</li>
                <li className="flex items-center gap-2"><Download className="size-4 text-primary" /> Toque em “Instalar app” ou “Adicionar à tela inicial”</li>
              </ol>
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
