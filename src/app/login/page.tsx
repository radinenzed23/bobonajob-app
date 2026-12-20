import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <img src="/logo.svg" alt="BOBonajob" className="mx-auto mb-8 h-9" />
        <div className="card p-6">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-xs text-mute">
          Trouble signing in? Call or text <a className="underline" href="tel:+14376020069">437-602-0069</a>.
        </p>
      </div>
    </main>
  );
}
