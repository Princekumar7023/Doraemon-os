/**
 * Mails that must never leave the phone: OTPs and verification codes, password resets, bank and
 * card alerts, and payment confirmations. Checked on the subject, sender and snippet before anything
 * is sent to the AI. When in doubt, a mail is held back.
 */

const PATTERNS: RegExp[] = [
  // One-time codes and verification.
  /\botp\b/i,
  /one[\s-]?time[\s-]?(pass(word|code)?|pin|code)/i,
  /verification\s*(code|pin|link)/i,
  /verify\s+(your\s+)?(email|account|login|identity|phone)/i,
  /\b(security|login|sign[\s-]?in|auth(entication)?|access|confirmation)\s*code\b/i,
  /\bcode\s*(is|:)\s*\d{4,8}\b/i,
  /\b\d{4,8}\s+is\s+your\b/i,
  /\b2fa\b|two[\s-]?factor|2[\s-]?step/i,
  /\bpasscode\b|\bmpin\b|\btpin\b|\bupi\s*pin\b|\bcvv\b/i,
  // Passwords and account security.
  /pass(word)?\s*(reset|change|changed|recovery)/i,
  /reset\s+(your\s+)?pass(word)?/i,
  /forgot\s+(your\s+)?pass(word)?/i,
  /new\s+(sign[\s-]?in|login)\s+(to|from|on|detected)|security\s+alert|suspicious\s+(activity|sign[\s-]?in|login)/i,
  // Banks and cards.
  /\b(debited|credited)\b/i,
  /\b(a\/c|acct|account)\s*(no\.?|number|ending|xx)/i,
  /\bxx+\d{2,4}\b|\*{2,}\d{3,4}\b|ending\s+(in|with)\s+\d{3,4}/i,
  /(credit|debit)\s*card/i,
  /card\s*(statement|transaction|alert|payment|ending|blocked)/i,
  /(bank|account)\s*(statement|alert|balance)/i,
  /available\s+(bal|balance)|\bavl\s*bal\b/i,
  /\b(neft|imps|rtgs)\b/i,
  /\bupi\b.*\b(txn|transaction|ref|debited|credited|payment)\b/i,
  /\bemi\b.*\b(due|debit|bounce)/i,
  // Payments.
  /payment\s*(successful|received|confirmation|confirmed|failed|done|of\s+(rs|inr|₹))/i,
  /(transaction|txn)\s*(id|successful|alert|failed|ref)/i,
  /(paid|received)\s+(rs\.?|inr|₹)\s*\d/i,
  /(rs\.?|inr|₹)\s*[\d,]+(\.\d+)?\s*(has been|was|is)?\s*(debited|credited|paid|received|deducted|spent)/i,
  /(receipt|invoice)\s+for\s+your\s+(payment|order)/i,
  // Hinglish.
  /\bkhate\s+se\b|\bkhata\b.*\b(kata|jama)\b/i,
  /paise?\s+(kat|jama|bhej)/i,
  /\b(rakam|rashi)\b.*\b(kati|jama)\b/i,
  /\bcode\s+(kisi\s+ko\s+)?(na\s+batay|share\s+na|mat\s+bata)/i,
  /kisi\s+ke\s+saath\s+share\s+(na|mat)/i,
];

/** Senders that are banks, cards or payment apps, whatever the words. */
const SENDERS = /(bank|hdfc|icici|sbi|axis|kotak|yesbank|indusind|paytm|phonepe|razorpay|cred\.club|amex|visa|mastercard|rupay|bhim|npci|alerts?@|otp@|noreply@.*(bank|pay))/i;

export type MailLike = { subject: string; sender: string; snippet: string };

export function isSensitiveMail({ subject, sender, snippet }: MailLike): boolean {
  if (SENDERS.test(sender)) return true;
  const text = `${subject}\n${snippet}`;
  return PATTERNS.some((pattern) => pattern.test(text));
}
