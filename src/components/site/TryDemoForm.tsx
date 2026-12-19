"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { tryDemo } from "@/app/demo/actions";
import { Button } from "@/components/ui/button";

function StartButton({ variant, size, className }: Pick<React.ComponentProps<typeof Button>, "variant" | "size" | "className">) {
  const { pending } = useFormStatus();
  return (
    <>
      <Button type="submit" variant={variant} size={size} className={className} disabled={pending} aria-busy={pending}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
        {pending ? "Setting up your demo" : "Try the live demo"}
      </Button>
      <span role="status" className="sr-only">
        {pending ? "Setting up your own sample workspace. This takes a few seconds." : ""}
      </span>
    </>
  );
}

// One click opens a sample distributor that belongs to this browser. It takes a few seconds to
// set up, so the button says so and cannot be pressed again meanwhile, which would make a second one.
export function TryDemoForm(props: Pick<React.ComponentProps<typeof Button>, "variant" | "size" | "className">) {
  return (
    <form action={tryDemo}>
      <StartButton {...props} />
    </form>
  );
}
