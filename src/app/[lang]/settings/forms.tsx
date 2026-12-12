"use client";

import { useActionState, useState } from "react";
import { deleteAccount, deleteAvatar, updateProfile, uploadAvatar } from "@/actions/profile";
import { Avatar } from "@/components/Avatar";
import { FieldError, FormAlert } from "@/components/FormMessages";
import { SubmitButton } from "@/components/SubmitButton";
import { useI18n } from "@/i18n/client";

export function ProfileForm({ username, email, bio }: { username: string; email: string; bio: string }) {
  const [state, formAction] = useActionState(updateProfile, undefined);
  const errors = state?.fieldErrors;
  const { t } = useI18n();

  return (
    <form action={formAction} className="space-y-5">
      <FormAlert error={state?.error} success={state?.success} />

      <div>
        <label htmlFor="username" className="field-label">
          {t.settings.username}
        </label>
        <input
          id="username"
          name="username"
          required
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9_]+"
          defaultValue={state?.values?.username ?? username}
          aria-invalid={!!errors?.username}
          aria-describedby="username-error"
          className="field"
        />
        <FieldError id="username-error" errors={errors?.username} />
      </div>

      <div>
        <label htmlFor="email" className="field-label">
          {t.settings.email} <span className="font-normal text-ink-soft/70 not-italic">{t.settings.emailHint}</span>
        </label>
        <input id="email" value={email} readOnly disabled className="field cursor-not-allowed opacity-60" />
      </div>

      <div>
        <label htmlFor="bio" className="field-label">
          {t.settings.bio} <span className="font-normal text-ink-soft/70 not-italic">{t.settings.bioHint}</span>
        </label>
        {/* liniertes Papier */}
        <textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={300}
          defaultValue={state?.values?.bio ?? bio}
          aria-invalid={!!errors?.bio}
          aria-describedby="bio-error"
          placeholder={t.settings.bioPlaceholder}
          className="field resize-y border-solid border-ink/15 bg-[repeating-linear-gradient(transparent_0,transparent_27px,rgb(58_38_24/0.12)_27px,rgb(58_38_24/0.12)_28px)] leading-7"
        />
        <FieldError id="bio-error" errors={errors?.bio} />
      </div>

      <SubmitButton pendingText={t.common.saving}>{t.settings.saveChanges}</SubmitButton>
    </form>
  );
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function AvatarForm({ avatarUrl }: { avatarUrl: string | null }) {
  const [state, formAction] = useActionState(uploadAvatar, undefined);
  const [clientError, setClientError] = useState<string>();
  const [fileName, setFileName] = useState<string>();
  const { t } = useI18n();

  // Früh im Browser prüfen – zu große Dateien würden sonst am Upload-Limit scheitern
  function checkFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file && file.size > MAX_AVATAR_BYTES) {
      setClientError(t.actions.imageTooLarge);
      e.target.value = "";
    } else if (file && !["image/jpeg", "image/png"].includes(file.type)) {
      setClientError(t.actions.imageType);
      e.target.value = "";
    } else {
      setClientError(undefined);
    }
    setFileName(e.target.value ? file?.name : undefined);
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-center">
        <Avatar src={avatarUrl} size={128} alt={t.settings.currentAvatar} />
      </div>

      <form action={formAction} className="space-y-3">
        <FormAlert error={clientError ?? state?.error} success={clientError ? undefined : state?.success} />
        <label
          htmlFor="avatar"
          className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-ink/20 px-4 py-5 text-center transition-colors hover:border-terracotta/60 hover:bg-parchment-deep/50"
        >
          <span className="font-serif text-sm font-semibold text-ink italic">
            {fileName ?? t.settings.chooseImage}
          </span>
          <span className="text-xs text-ink-soft">{t.settings.imageHint}</span>
        </label>
        <input
          id="avatar"
          name="avatar"
          type="file"
          accept="image/jpeg,image/png"
          required
          onChange={checkFile}
          className="sr-only"
        />
        <SubmitButton pendingText={t.settings.uploading} className="btn-primary w-full">
          {avatarUrl ? t.settings.replaceImage : t.settings.upload}
        </SubmitButton>
      </form>

      {avatarUrl && (
        <form action={deleteAvatar}>
          <SubmitButton pendingText={t.settings.removing} className="btn-ghost-ink w-full">
            {t.settings.removeImage}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

export function DeleteAccountForm() {
  const [state, formAction] = useActionState(deleteAccount, undefined);
  const { t } = useI18n();

  return (
    <form action={formAction} className="space-y-4">
      <p className="leading-relaxed text-ink-soft">{t.settings.deleteText}</p>
      <FormAlert error={state?.error} />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="delete-password" className="field-label">
            {t.settings.confirmPassword}
          </label>
          <input
            id="delete-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="field"
          />
        </div>
        <SubmitButton pendingText={t.settings.deleting} className="btn-danger shrink-0">
          {t.settings.deleteFinal}
        </SubmitButton>
      </div>
    </form>
  );
}
