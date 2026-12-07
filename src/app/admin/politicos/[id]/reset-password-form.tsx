"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { resetPoliticoPasswordAction, type ActionState } from "../../actions";
import { FormMessage } from "@/components/ui/field";
import { SubmitButton } from "@/components/submit-button";

type State = ActionState & { password?: string | null; email?: string | null };

export function ResetPasswordForm({ politicoId }: { politicoId: string }) {
  const [state, formAction] = useActionState<State, FormData>(resetPoliticoPasswordAction, {});

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="id" value={politicoId} />
      <p className="text-sm text-[var(--muted)]">
        Generá una clave nueva y entregásela al político. La anterior deja de servir.
      </p>
      <SubmitButton pendingLabel="Generando…" variant="outline" className="w-full">
        <KeyRound className="size-4" />
        Regenerar contraseña
      </SubmitButton>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.ok ? <FormMessage tone="success">{state.ok}</FormMessage> : null}
      {state.password ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <p className="text-[11px] font-semibold tracking-wide text-[var(--muted)] uppercase">
            Contraseña temporal
          </p>
          <p className="mt-1 font-mono text-sm break-all text-[var(--foreground)]">{state.password}</p>
          {state.email ? (
            <p className="mt-2 text-xs text-[var(--muted)]">Para {state.email}</p>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
