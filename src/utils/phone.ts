// Same rule as the API: the number (without its country code) is digits only, and with the
// country code it has at most 15 digits (E.164). Returns the error message, or null when valid.
export const getPhoneError = (
  phone: unknown,
  extension?: unknown,
): string | null => {
  const number = String(phone ?? "").trim();
  if (!number) return "Phone number is required!";
  if (!/^\d+$/.test(number)) return "Phone number must contain digits only.";

  const codeDigits = String(extension ?? "").replace(/\D/g, "").length;
  if (number.length < 4 || codeDigits + number.length > 15) {
    return "Please enter a valid phone number.";
  }
  return null;
};
