import { startTransition, type FormEvent } from "react";

// Posts a form to a server action without React's reset of the form after an action. The reset
// would empty the file input, and a second step (check, then import) needs the same file.
export function submitTo(run: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(formData));
  };
}
