import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Wordmark } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  head: () => pageHead("Entrar", "Entre ou crie sua conta para praticar inglês por voz e guardar seu progresso."),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style={{ width: 18, height: 18 }}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Social sign-in returns here: once the session exists, continue to the app.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/topics", replace: true });
    });
  }, [navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    if (mode === "signin") {
      const { error: failure } = await supabase.auth.signInWithPassword({ email, password });
      if (failure) setError("E-mail ou senha incorretos, ou e-mail ainda não confirmado.");
      else void navigate({ to: "/topics", replace: true });
    } else {
      const { data, error: failure } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (failure) setError("Não foi possível criar a conta. Confira o e-mail e use uma senha com 6 ou mais caracteres.");
      else if (data.session) void navigate({ to: "/topics", replace: true });
      else setNotice("Enviamos um link de confirmação para o seu e-mail. Abra-o para ativar a conta.");
    }
    setBusy(false);
  }

  async function social(provider: "google" | "lovable") {
    setError(null);
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/auth` });
    if (result.error) {
      setError("Não foi possível entrar por esse método. Tente novamente.");
      return;
    }
    if (result.redirected) return;
    void navigate({ to: "/topics", replace: true });
  }

  async function forgot() {
    setError(null);
    if (!email) {
      setError("Digite seu e-mail acima para receber o link de nova senha.");
      return;
    }
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setNotice("Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha.");
  }

  const socialButton = "h-11 w-full justify-center gap-2.5 rounded-full border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium text-[#1F1F1F] hover:bg-[#F2F2F2] hover:text-[#1F1F1F]";

  return (
    <div className="grid min-h-screen place-items-center bg-background bg-ruled px-4 py-10">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-6 block text-center">
          <Wordmark />
        </Link>
        <div className="rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
          <h1 className="text-2xl font-semibold">{mode === "signin" ? "Bem-vindo de volta" : "Crie sua conta"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sua conta guarda suas sessões, seu progresso e seu banco de expressões.
          </p>

          <div className="mt-6 grid gap-2.5">
            <Button type="button" variant="outline" className={socialButton} onClick={() => social("google")}>
              <GoogleLogo />
              Continue with Google
            </Button>
            <Button type="button" variant="outline" className={socialButton} onClick={() => social("lovable")}>
              <LovableMark className="size-[18px]" />
              Continue with Lovable
            </Button>
          </div>

          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            ou com e-mail
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="text-sm text-success">
                {notice}
              </p>
            )}
            <Button type="submit" disabled={busy} className="h-11 rounded-full">
              {mode === "signin" ? "Entrar" : "Criar conta"}
            </Button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
              {mode === "signin" ? "Criar uma conta" : "Já tenho conta"}
            </button>
            {mode === "signin" && (
              <button type="button" className="text-muted-foreground hover:text-foreground hover:underline" onClick={forgot}>
                Esqueci minha senha
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
