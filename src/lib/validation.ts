import { z } from "zod";
import { de, type Dictionary } from "@/i18n/de";

// Gemeinsamer Rückgabetyp der Formular-Actions (für useActionState)
export type FormState =
  | {
      error?: string;
      success?: string;
      fieldErrors?: Record<string, string[] | undefined>;
      values?: Record<string, string>;
    }
  | undefined;

type Messages = Dictionary["validation"];

// ID-25: Schemas mit Meldungen in der Sprache der Anfrage. Die Konstanten darunter sind die deutsche Fassung.
export const makeUsernameSchema = (m: Messages) =>
  z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, m.username);

export const makePasswordSchema = (m: Messages) => z.string().min(8, m.passwordMin).max(72, m.passwordMax);

export const makeBioSchema = (m: Messages) => z.string().trim().max(300, m.bioMax);

export const usernameSchema = makeUsernameSchema(de.validation);
export const passwordSchema = makePasswordSchema(de.validation);
export const bioSchema = makeBioSchema(de.validation);

export const REVIEW_MAX_LENGTH = 5000;
