import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { Wordmark } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Nova senha", "Crie uma nova senha para a sua conta."),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (failure) setError("Não foi possível salvar. Abra de novo o link do e-mail e tente outra vez.");
    else void navigate({ to: "/topics", replace: true });
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background bg-ruled px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Wordmark />
        </div>
        <form onSubmit={submit} className="grid gap-4 rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
          <h1 className="text-2xl font-semibold">Crie uma nova senha</h1>
          <div className="grid gap-1.5">
            <Label htmlFor="new-password">Nova senha</Label>
            <Input id="new-password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-11 rounded-full">
            Salvar senha
          </Button>
        </form>
      </div>
    </div>
  );
}
