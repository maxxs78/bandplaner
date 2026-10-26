"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";

/** Button, der vor dem Ausfuehren einer Server Action nachfragt (z. B. "Termin festlegen", "Umfrage abschliessen"). */
export function ConfirmActionButton({
  action,
  label,
  confirmMessage,
  variant = "secondary",
  size = "sm",
  icon,
}: {
  action: () => Promise<void>;
  label: string;
  confirmMessage: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  icon?: React.ReactNode;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() => {
        if (confirm(confirmMessage)) {
          startTransition(() => action());
        }
      }}
    >
      {icon}
      {label}
    </Button>
  );
}
