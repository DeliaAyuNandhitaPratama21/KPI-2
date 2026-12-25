
"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

type PasswordInputProps = {
  inputClass: string;
};

export default function PasswordInput({
  inputClass,
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const { pending } = useFormStatus();

  return (
    <div className="relative">
      <input
        id="password"
        name="password"
        type={showPassword ? "text" : "password"}
        required
        minLength={8}
        autoComplete="new-password"
        placeholder="Masukan password"
        className={`${inputClass} pr-12`}
        disabled={pending}
      />

      <button
        type="button"
        disabled={pending}
        onClick={() => setShowPassword((prev) => !prev)}
        aria-label={
          showPassword ? "Sembunyikan password" : "Tampilkan password"
        }
        className="absolute right-4 top-1/2 -translate-y-1/2 text-[#777777] transition-colors hover:text-[#1f1e30] disabled:cursor-not-allowed"
      >
        {showPassword ? (
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
            <path d="M9.9 5.2A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a13.7 13.7 0 0 1-3.1 4.1" />
            <path d="M6.6 6.6C3.5 8.5 2 12 2 12s3.5 7 10 7c1.5 0 2.8-.3 4-.9" />
          </svg>
        ) : (
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}

export function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#B7FE1A] px-4 text-sm font-medium text-[#1f1e30] transition-colors hover:bg-[#a8ed12] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[130px]"
    >
      {pending ? "Menyimpan..." : "Tambah"}
    </button>
  );
}
