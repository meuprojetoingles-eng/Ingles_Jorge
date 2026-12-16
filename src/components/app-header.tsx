import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function Wordmark() {
  return (
    <span className="font-display text-lg font-semibold tracking-tight">
      Feynman <span className="highlighter px-0.5">English</span> AI
    </span>
  );
}

export function AppHeader() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const link = "rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground";
  const active = { className: "bg-secondary text-foreground" };
  return (
    <header className="border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Link to="/topics" className="shrink-0">
            <Wordmark />
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            <Link to="/topics" className={link} activeProps={active}>
              Tópicos
            </Link>
            <Link to="/progress" className={link} activeProps={active}>
              Progresso
            </Link>
          </nav>
        </div>
        <Button variant="ghost" size="sm" onClick={signOut}>
          <LogOut />
          Sair
        </Button>
      </div>
      <nav className="flex items-center gap-1 px-4 pb-2 sm:hidden">
        <Link to="/topics" className={link} activeProps={active}>
          Tópicos
        </Link>
        <Link to="/progress" className={link} activeProps={active}>
          Progresso
        </Link>
      </nav>
    </header>
  );
}
