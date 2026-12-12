"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { RegisterRequest } from "@amtsbrief/shared";
import { translateError } from "@/lib/api/errors";
import { useLogin, useMe, useRegister } from "@/lib/api/queries";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

type Mode = "login" | "register";
type FieldErrors = Partial<Record<"email" | "password", string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOCKING = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

export function AuthForm({ mode }: { mode: Mode }) {
  const t = useTranslations("Auth");
  const tErr = useTranslations("Errors");
  const locale = useLocale();
  const router = useRouter();
  const me = useMe();
  const login = useLogin();
  const register = useRegister();
  const mutation = mode === "login" ? login : register;
  const id = useId();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (me.data) router.replace("/letters");
  }, [me.data, router]);

  const hasErrors = Object.keys(fieldErrors).length > 0 || mutation.isError;
  useEffect(() => {
    if (hasErrors) errorRef.current?.focus();
  }, [hasErrors, mutation.error, fieldErrors]);

  function validate(email: string, password: string): FieldErrors {
    const errors: FieldErrors = {};
    if (!EMAIL_RE.test(email)) errors.email = t("invalidEmail");
    if (mode === "register" && password.length < 10) errors.password = t("passwordTooShort");
    if (mode === "login" && password.length === 0) errors.password = t("passwordRequired");
    return errors;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const errors = validate(email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const onSuccess = () => router.replace("/letters");
    if (mode === "login") login.mutate({ email, password }, { onSuccess });
    else
      register.mutate({ email, password, uiLocale: locale } satisfies RegisterRequest, {
        onSuccess,
      });
  }

  const emailErrorId = `${id}-email-error`;
  const passwordHintId = `${id}-password-hint`;
  const passwordErrorId = `${id}-password-error`;

  return (
    <div className="mx-auto w-full max-w-sm">
      <h1 className="mb-6 text-2xl font-bold">
        {mode === "login" ? t("loginTitle") : t("registerTitle")}
      </h1>

      {hasErrors && (
        <div ref={errorRef} tabIndex={-1} className="mb-4">
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              {mutation.isError ? translateError(tErr, mutation.error) : t("formErrors")}
            </AlertDescription>
          </Alert>
        </div>
      )}

      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-email`}>{t("email")}</Label>
          <Input
            id={`${id}-email`}
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? emailErrorId : undefined}
          />
          {fieldErrors.email && (
            <p id={emailErrorId} className="text-sm text-destructive">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-password`}>{t("password")}</Label>
          <Input
            id={`${id}-password`}
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "register" ? 10 : undefined}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={
              [
                mode === "register" ? passwordHintId : null,
                fieldErrors.password ? passwordErrorId : null,
              ]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {mode === "register" && (
            <p id={passwordHintId} className="text-sm text-muted-foreground">
              {t("passwordHint")}
            </p>
          )}
          {fieldErrors.password && (
            <p id={passwordErrorId} className="text-sm text-destructive">
              {fieldErrors.password}
            </p>
          )}
        </div>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending
            ? t("submitting")
            : mode === "login"
              ? t("submitLogin")
              : t("submitRegister")}
        </Button>
      </form>

      <p className="mt-6 text-sm">
        {mode === "login" ? t("noAccount") : t("haveAccount")}{" "}
        <Link
          href={mode === "login" ? "/register" : "/login"}
          className="font-medium text-primary underline"
        >
          {mode === "login" ? t("toRegister") : t("toLogin")}
        </Link>
      </p>
      {MOCKING && mode === "login" && (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("demoHint", { email: "demo@example.com", password: "demo-password" })}
        </p>
      )}
    </div>
  );
}
