import { AuthShell } from "@cod/ui";
import { SignUpForm } from "./form";

export default function SignUpPage() {
  return (
    <AuthShell
      product="Workers Portal"
      title="Join the workers"
      intro="Fill this in once. An admin will approve you."
    >
      <SignUpForm />
    </AuthShell>
  );
}
