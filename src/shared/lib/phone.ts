/** Mobile numbers are Indian: ten digits that start with 6 to 9, kept as +91 98765 43210. The backend has the same rule. */
export const isMobile = (text: string) => /^(\+91|0091|91|0)?[6-9]\d{9}$/.test(text.replace(/[\s()-]/g, ""));

export const WRONG_MOBILE = "Enter a 10 digit Indian mobile number.";

/** What the box shows after +91. A number from another country that was saved long ago is shown as it is. */
export function mobileDigits(value: string) {
  if (value.startsWith("+") && !value.startsWith("+91")) return value;
  return value.replace(/^\+91/, "").replace(/\D/g, "");
}

/** What was typed or pasted as the number that is kept. A pasted +91 or 0 in front is dropped. */
export function typedMobile(text: string) {
  let digits = text.replace(/\D/g, "");
  if (digits.length > 10) digits = digits.replace(/^(0091|91|0)/, "");
  digits = digits.slice(0, 10);
  return digits && `+91 ${digits.slice(0, 5)}${digits.length > 5 ? ` ${digits.slice(5)}` : ""}`;
}
