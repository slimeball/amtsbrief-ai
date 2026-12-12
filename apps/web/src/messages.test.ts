import { ApiErrorCode } from "@amtsbrief/shared";
import { describe, expect, it } from "vitest";
import de from "../messages/de.json";
import en from "../messages/en.json";
import zh from "../messages/zh.json";
import { CLIENT_ERROR_CODES } from "@/lib/api/errors";
import { KNOWN_FAILURE_REASONS } from "@/lib/failure-reason";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string"
      ? { ...acc, [path]: value }
      : { ...acc, ...flatten(value, path) };
  }, {});
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const locales = { en: flatten(en), de: flatten(de), zh: flatten(zh) };

describe("message files (AC8.1)", () => {
  it.each(["de", "zh"] as const)("%s has exactly the same keys as en", (locale) => {
    expect(Object.keys(locales[locale]).sort()).toEqual(Object.keys(locales.en).sort());
  });

  it.each(["de", "zh"] as const)("%s uses the same ICU placeholders as en", (locale) => {
    for (const [key, text] of Object.entries(locales.en)) {
      expect(placeholders(locales[locale][key] ?? ""), `${locale}:${key}`).toEqual(
        placeholders(text),
      );
    }
  });

  it.each(["en", "de", "zh"] as const)("%s has no empty messages", (locale) => {
    expect(Object.entries(locales[locale]).filter(([, text]) => text.trim() === "")).toEqual([]);
  });

  it.each(["en", "de", "zh"] as const)(
    "%s translates every API error code, client code and failure reason",
    (locale) => {
      const keys = Object.keys(locales[locale]);
      for (const code of [...ApiErrorCode.options, ...CLIENT_ERROR_CODES, "UNKNOWN"]) {
        expect(keys).toContain(`Errors.${code}`);
      }
      for (const reason of KNOWN_FAILURE_REASONS) expect(keys).toContain(`FailureReason.${reason}`);
    },
  );
});
