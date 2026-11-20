import { parsePhoneNumberFromString } from "libphonenumber-js";
import { getLocales } from "expo-localization";

const DEFAULT_COUNTRY_CODE = "GH";

/**
 * Normalize a phone number to E.164 format (+233XXXXXXXXX)
 * Used for consistent storage and querying across the application.
 */
export function normalizePhoneNumber(phoneNumber, countryCode) {
  const input = String(phoneNumber || "").trim();
  if (!input) return null;

  const resolvedCountryCode = countryCode || getLocales()[0]?.regionCode || DEFAULT_COUNTRY_CODE;

  const parsed = parsePhoneNumberFromString(input, resolvedCountryCode);
  if (parsed?.isValid()) {
    return parsed.number; // E.164 format with + prefix
  }

  // Fallback: try to parse without country code, then with default
  const digits = input.replace(/^\+/, "").replace(/\D/g, "");
  if (/^[1-9]\d{9,14}$/.test(digits)) {
    const withCountry = parsePhoneNumberFromString(`+${digits}`);
    if (withCountry?.isValid()) {
      return withCountry.number;
    }
    // Default to resolved country if we can't parse
    const withDefault = parsePhoneNumberFromString(digits, resolvedCountryCode);
    if (withDefault?.isValid()) {
      return withDefault.number;
    }
  }

  return null;
}

/**
 * Normalize phone numbers array for contacts sync
 */
export function normalizePhoneNumbers(phoneNumbers, countryCode) {
  return phoneNumbers
    .map((num) => normalizePhoneNumber(num, countryCode))
    .filter(Boolean);
}