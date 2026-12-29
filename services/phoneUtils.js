import { parsePhoneNumberFromString } from "libphonenumber-js";
import { getLocales } from "expo-localization";

const DEFAULT_COUNTRY_CODE = "GH";
const PHONE_IDENTIFIER_PATTERN = /^[+\d()[\].\s-]+$/;

/**
 * Read values that may have been stored as either a raw string or JSON.
 * Older auth flows used both formats for phoneNumber in AsyncStorage.
 */
export function readStoredValue(value) {
  if (value == null) return null;
  const rawValue = String(value).trim();
  if (!rawValue) return null;

  try {
    const parsed = JSON.parse(rawValue);
    if (parsed == null) return null;
    return typeof parsed === "string" ? parsed.trim() || null : rawValue;
  } catch {
    return rawValue;
  }
}

/**
 * Normalize a phone number to E.164 format (+233XXXXXXXXX)
 * Used for consistent storage and querying across the application.
 */
export function normalizePhoneNumber(phoneNumber, countryCode) {
  const input = readStoredValue(phoneNumber);
  if (!input) return null;

  const resolvedCountryCode =
    countryCode || getLocales()[0]?.regionCode || DEFAULT_COUNTRY_CODE;
  const countryCodes = [...new Set([resolvedCountryCode, DEFAULT_COUNTRY_CODE])];

  for (const region of countryCodes) {
    const parsed = parsePhoneNumberFromString(input, region);
    if (parsed?.isValid()) {
      return parsed.number; // E.164 format with + prefix
    }
  }

  // Fallback: try to parse without country code, then with known app regions.
  const digits = input.replace(/^\+/, "").replace(/\D/g, "");
  const candidates = [digits];
  // Some local numbers retain a trunk prefix (for example 024... in Ghana).
  if (digits.startsWith("0")) candidates.push(digits.slice(1));

  for (const candidate of candidates) {
    if (!/^\d{9,15}$/.test(candidate)) continue;

    const withCountry = parsePhoneNumberFromString(`+${candidate}`);
    if (withCountry?.isValid()) {
      return withCountry.number;
    }

    for (const region of countryCodes) {
      const withDefault = parsePhoneNumberFromString(candidate, region);
      if (withDefault?.isValid()) {
        return withDefault.number;
      }
    }
  }

  return null;
}

/**
 * Resolve a chat route identifier without corrupting non-phone user IDs.
 * Phone-shaped values are canonicalized; opaque IDs are preserved as-is.
 */
export function resolveChatIdentifier(value, countryCode) {
  const identifier = readStoredValue(Array.isArray(value) ? value[0] : value);
  if (!identifier) return null;
  if (!PHONE_IDENTIFIER_PATTERN.test(identifier)) return identifier;
  return normalizePhoneNumber(identifier, countryCode);
}

/**
 * Normalize phone numbers array for contacts sync
 */
export function normalizePhoneNumbers(phoneNumbers, countryCode) {
  return phoneNumbers
    .map((num) => normalizePhoneNumber(num, countryCode))
    .filter(Boolean);
}